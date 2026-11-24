// Windows browser walkthrough. Database.ps1 -Action TestBrowser creates an isolated schema.
// Uses native Node APIs and a transparent API relay; no mocked account/group responses.
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const backend = path.resolve(root, '../bill-splitter-backend');
const artifacts = path.join(root, '.verification');
const dist = path.join(root, 'dist/bill-splitter-frontend/browser');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let java, browser, ws, cdp;
let phase = 'startup';
const balanceScenario = process.argv[2] === 'balances';
const settlementScenario = process.argv[2] === 'settlements';
const revisionScenario = process.argv[2] === 'revisions';
const expenseScenario = process.argv[2] === 'expenses' || balanceScenario || settlementScenario || revisionScenario;
let dropNextExpenseResponse = false;
let dropNextRepaymentResponse = false;
let dropNextEditResponse = false;
const upstream = 'http://127.0.0.1:18082';
const password = 'browser-password-123';
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  // Serve only built root-level assets; every application route falls back to index.
  const filename = path.join(dist, path.basename(pathname));
  const target = pathname !== '/' && fs.existsSync(filename) && fs.statSync(filename).isFile() ? filename : path.join(dist, 'index.html');
  response.setHeader('Content-Type', target.endsWith('.js') ? 'text/javascript' : target.endsWith('.css') ? 'text/css' : 'text/html');
  fs.createReadStream(target).pipe(response);
});

async function api(method, endpoint, body, token) {
  const response = await fetch(upstream + '/api' + endpoint, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  const content = await response.text();
  return { status: response.status, body: content ? JSON.parse(content) : null };
}

(async () => {
  for (const setting of ['BROWSER_DB_URL', 'BROWSER_DB_USERNAME', 'BROWSER_DB_PASSWORD', 'BROWSER_DB_SCHEMA'])
    assert(process.env[setting], 'Run through Database.ps1 -Action TestBrowser; missing ' + setting);
  assert(/^browser_groups_[a-f0-9]{32}$/.test(process.env.BROWSER_DB_SCHEMA), 'Expected an isolated browser schema');
  fs.mkdirSync(artifacts, { recursive: true });
  const log = fs.createWriteStream(path.join(artifacts, 'groups-backend.log'));
  let output = '';
  const javaPath = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin/java.exe') : 'java.exe';
  java = spawn(javaPath, ['-jar', 'target/bill-splitter-backend-0.0.1-SNAPSHOT.jar', '--spring.profiles.active=browser-test', '--server.port=18082'], {
    cwd: backend, windowsHide: true,
    env: { ...process.env, DB_URL: process.env.BROWSER_DB_URL, DB_USERNAME: process.env.BROWSER_DB_USERNAME,
      DB_PASSWORD: process.env.BROWSER_DB_PASSWORD, JWT_SECRET: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      SPRING_FLYWAY_SCHEMAS: process.env.BROWSER_DB_SCHEMA, SPRING_FLYWAY_DEFAULT_SCHEMA: process.env.BROWSER_DB_SCHEMA }
  });
  java.stdout.on('data', chunk => { output += chunk; log.write(chunk); });
  java.stderr.on('data', chunk => log.write(chunk));
  for (let i = 0; i < 400 && !output.includes('Started BillSplitterBackendApplication'); i++) {
    assert.equal(java.exitCode, null, 'Backend exited; inspect .verification/groups-backend.log'); await pause(100);
  }
  assert(output.includes('Started BillSplitterBackendApplication'), 'Backend startup timed out');
  const people = [
    { name: 'Alice Test', email: 'alice@example.com', password },
    { name: 'Bob Test', email: 'bob@example.com', password },
    { name: 'Cara Test', email: 'cara@example.com', password }
  ];
  for (const person of people) assert.equal((await api('POST', '/auth/register', person)).status, 201);
  const outsider = await api('POST', '/auth/login', people[2]);
  const friend = await api('POST', '/auth/login', people[1]);
  assert.equal(outsider.status, 200); assert.equal(friend.status, 200);

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profileDir = path.join(artifacts, 'groups-edge-' + Date.now());
  browser = spawn(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await pause(100);
  const debugPort = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  let targets;
  for (let i = 0; i < 100 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`, { signal: AbortSignal.timeout(1000) })).json(); }
    catch (error) { if (i === 99) throw error; await pause(100); }
  }
  ws = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let sequence = 0;
  const requests = new Map();
  const browserErrors = [];
  cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { requests.delete(id); reject(new Error('Browser command timed out: ' + method)); }, 20000);
    requests.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.onclose = () => { for (const pending of requests.values()) pending.reject(new Error('Test browser disconnected')); requests.clear(); };
  ws.onmessage = async event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const pending = requests.get(message.id); requests.delete(message.id);
      if (pending) { if (message.error) pending.reject(new Error(JSON.stringify(message.error))); else pending.resolve(message.result); }
    } else if (message.method === 'Runtime.exceptionThrown') {
      browserErrors.push(message.params.exceptionDetails.text);
    } else if (message.method === 'Fetch.requestPaused') {
      const { request, requestId } = message.params;
      try {
        let status = 204, body = '';
        if (request.method !== 'OPTIONS') {
          const headers = { ...request.headers, Origin: 'http://localhost:4200' };
          for (const key of Object.keys(headers)) if (['host', 'content-length', 'connection', 'origin'].includes(key.toLowerCase()) && key !== 'Origin') delete headers[key];
          const url = new URL(request.url);
          const response = await fetch(upstream + url.pathname + url.search, { method: request.method,
            headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.postData,
            signal: AbortSignal.timeout(15000) });
          status = response.status; body = await response.text();
          if (dropNextEditResponse && request.method === 'PUT' && /\/expenses\/\d+$/.test(url.pathname) && status === 200) {
            dropNextEditResponse = false; await cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionClosed' }); return;
          }
          if (dropNextExpenseResponse && request.method === 'POST' && url.pathname.endsWith('/expenses') && status === 201) {
            dropNextExpenseResponse = false;
            await cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionClosed' }); return;
          }
          if (dropNextRepaymentResponse && request.method === 'POST' && url.pathname.endsWith('/settlements') && status === 201) {
            dropNextRepaymentResponse = false;
            await cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionClosed' }); return;
          }
        }
        await cdp('Fetch.fulfillRequest', { requestId, responseCode: status,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: origin },
            { name: 'Access-Control-Allow-Headers', value: 'Authorization, Content-Type' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, PUT, DELETE, OPTIONS' }],
          body: Buffer.from(body).toString('base64') });
      } catch (error) {
        // Navigation can cancel an intercepted request while its upstream response is in flight.
        if (!error.message.includes('Invalid InterceptionId')) {
          browserErrors.push(error.message);
          try { await cdp('Fetch.failRequest', { requestId, errorReason: 'Failed' }); }
          catch (failure) { if (!failure.message.includes('Invalid InterceptionId')) browserErrors.push(failure.message); }
        }
      }
    }
  };
  async function evaluate(expression) {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    assert(!result.exceptionDetails, result.exceptionDetails?.exception?.description || result.exceptionDetails?.text);
    return result.result.value;
  }
  async function until(expression) {
    for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await pause(100); }
    throw new Error('Timed out: ' + expression + '\n' + await evaluate('document.body.innerText'));
  }
  async function input(id, value) {
    await until(`!!document.getElementById(${JSON.stringify(id)})`);
    await evaluate(`(() => { const field = document.getElementById(${JSON.stringify(id)}); field.value = ${JSON.stringify(value)}; field.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  }
  async function button(label) {
    await evaluate(`(() => { const target = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)}); if (!target) throw new Error('Button missing'); target.click(); })()`);
    await pause(100);
  }
  async function login(person) {
    if (await evaluate('!!document.querySelector("header button")')) {
      await evaluate('document.querySelector("header button").click()'); await until('location.pathname === "/login"');
    } else { await cdp('Page.navigate', { url: origin + '/login' }); }
    await until('!!document.getElementById("login-email")');
    await input('login-email', person.email); await input('login-password', password);
    await evaluate('document.querySelector("form").requestSubmit()');
    await until('location.pathname === "/dashboard" && !!document.querySelector("main h1")');
    await evaluate(`document.querySelector('nav a[href="/groups"]').click()`);
    await until('location.pathname === "/groups" && !!document.querySelector(".list-heading")');
  }
  async function openGroup(id, name) {
    await cdp('Page.navigate', { url: origin + '/groups/' + id });
    await until(`document.querySelector('main h1')?.textContent === ${JSON.stringify(name)}`);
  }
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Fetch.enable', { patterns: [{ urlPattern: '*localhost:8080/api/*', requestStage: 'Request' }] });
  await cdp('Page.navigate', { url: origin + '/login' });
  phase = 'owner login and creation';
  await login(people[0]); await button('Create group');
  await input('group-name', 'Weekend getaway'); await input('group-description', 'A shared trip with friends.');
  await evaluate('document.querySelector("form").requestSubmit()');
  await until('location.pathname.startsWith("/groups/") && !!document.getElementById("invite-email")');
  const id = await evaluate('Number(location.pathname.split("/")[2])');
  if (expenseScenario) {
    phase = 'expense membership';
    for (const person of people.slice(1)) {
      await input('invite-email', person.email); await evaluate('document.getElementById("invite-email").form.requestSubmit()');
      await until(`document.querySelector('.pending-list')?.textContent.includes(${JSON.stringify(person.email)})`);
    }
    for (const person of people.slice(1)) { await login(person); await button('Accept'); await until(`location.pathname === '/groups/${id}' && !!document.querySelector('.member-list')`); }
    await login(people[0]); await openGroup(id, 'Weekend getaway');
    await evaluate(`document.querySelector('a[href="/groups/${id}/expenses/new"]').click()`);
    await until('!!document.getElementById("expense-total")');
    await input('expense-description', 'Dinner for three'); await input('expense-total', '900');
    await until('document.querySelectorAll(".expense-grid .share-list li").length === 3 && document.querySelector(".share-list").textContent.includes("300.00")');
    const layouts = [];
    async function checkLayout(page) {
      for (const width of [320, 375, 760, 1280]) {
        await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 760 }); await pause(100);
        const scrollWidth = await evaluate('document.documentElement.scrollWidth'); assert(scrollWidth <= width, page + ' overflow at ' + width);
        layouts.push({ page, width, scrollWidth });
        if ([375, 1280].includes(width)) {
          const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
          fs.writeFileSync(path.join(artifacts, `expense-${page}-${width}.png`), Buffer.from(shot.data, 'base64'));
        }
      }
    }
    phase = 'expense form layouts'; await checkLayout('form');
    phase = 'expense save'; await button('Save expense');
    await until('location.pathname.startsWith("/expenses/") && document.querySelector("main h1")?.textContent === "Dinner for three"');
    const expenseId = await evaluate('Number(location.pathname.split("/")[2])');
    const ownerLogin = await api('POST', '/auth/login', people[0]); const ownerToken = ownerLogin.body.token;
    const actual = await api('GET', '/expenses/' + expenseId, undefined, ownerToken);
    assert.deepEqual(actual.body.shares.map(s => s.amount), ['300.00', '300.00', '300.00']);
    await cdp('Page.reload'); await until('document.querySelectorAll(".expense-grid .share-list li").length === 3');
    await checkLayout('detail');
    if (revisionScenario) {
      const memberIds = actual.body.shares.map(s => s.userId);
      async function select(fieldId,value) { await evaluate(`(() => { const field=document.getElementById(${JSON.stringify(fieldId)}); field.value=${JSON.stringify(value)}; field.dispatchEvent(new Event('change',{bubbles:true})); })()`); await pause(100); }
      phase = 'confirmed repayment before correction';
      const pending = await api('POST', `/groups/${id}/settlements`, { requestId:crypto.randomUUID(), recipientId:memberIds[0], amount:'300.00',currency:'INR',settlementDate:'2026-10-06' }, friend.body.token);
      assert.equal(pending.status,201); const repaymentId=pending.body.id; assert.equal((await api('POST',`/settlements/${repaymentId}/confirm`,{},ownerToken)).status,200);
      phase = 'exact edit and lost response';
      await cdp('Page.navigate',{url:origin+`/expenses/${expenseId}/edit`}); await until('document.getElementById("expense-total")?.value === "900.00"');
      await input('expense-total','300'); await select('split-method','EXACT');
      for (const memberId of memberIds) await input('split-'+memberId,'100');
      await input('edit-reason','Correct receipt total'); await checkLayout('exact-edit');
      dropNextEditResponse=true; await button('Save expense'); await until('!!document.querySelector("main [role=alert]")');
      assert.equal((await api('GET',`/expenses/${expenseId}/revisions`,undefined,ownerToken)).body.totalItems,2);
      await button('Save expense'); await until(`location.pathname === '/expenses/${expenseId}' && document.querySelectorAll('.revision-history details').length === 2`);
      let current = await api('GET','/expenses/'+expenseId,undefined,ownerToken); assert.equal(current.body.expense.version,1); assert.equal(current.body.expense.splitMethod,'EXACT');
      assert.deepEqual((await api('GET',`/groups/${id}/balances`,undefined,ownerToken)).body.members.map(m=>m.balance),['-100.00','200.00','-100.00']);
      await evaluate('document.querySelectorAll(".revision-history details").forEach(d=>d.open=true)'); await checkLayout('revision-history');
      assert.equal((await api('GET',`/expenses/${expenseId}/revisions`,undefined,ownerToken)).body.items[1].snapshot.expense.total,'900.00');
      phase = 'stale edit and explicit reload';
      await cdp('Page.navigate',{url:origin+`/expenses/${expenseId}/edit`}); await until('document.getElementById("expense-total")?.value === "300.00"');
      const remote = { requestId:crypto.randomUUID(), description:'Server corrected dinner',category:current.body.expense.category,total:'300.00',currency:'INR',expenseDate:current.body.expense.expenseDate,payerId:memberIds[0],participantIds:memberIds,splitMethod:'EXACT',splitValues:memberIds.map(userId=>({userId,value:'100'})) };
      assert.equal((await api('PUT','/expenses/'+expenseId,{expense:remote,expectedVersion:1,reason:'Concurrent correction'},ownerToken)).status,200);
      await input('expense-description','Stale draft'); await input('edit-reason','Metadata correction'); await button('Save expense'); await until('document.querySelector("main")?.innerText.includes("Reload latest expense")');
      assert.equal(await evaluate('document.querySelector("button[type=submit]").disabled'),true);
      await button('Reload latest expense'); await until('document.getElementById("expense-description")?.value === "Server corrected dinner"');
      await button('Save expense'); await until(`location.pathname === '/expenses/${expenseId}' && document.querySelectorAll('.revision-history details').length === 4`);
      phase = 'void confirmation and preserved repayment';
      await button('Void expense'); await until('!!document.getElementById("void-reason")'); await input('void-reason','Duplicate receipt'); await checkLayout('void-confirmation');
      await evaluate('document.querySelector("app-confirmation-panel button").click()'); await until('document.querySelector("main")?.innerText.includes("Voided expense")');
      await cdp('Page.reload'); await until('document.querySelectorAll(".revision-history details").length === 5');
      assert.deepEqual((await api('GET',`/groups/${id}/balances`,undefined,ownerToken)).body.members.map(m=>m.balance),['-300.00','300.00','0.00']);
      assert.equal((await api('GET','/settlements/'+repaymentId,undefined,ownerToken)).body.status,'CONFIRMED');
      phase = 'percentage and weighted creation';
      for (const [method,values,expected] of [['PERCENTAGE',['33.333333','33.333333','33.333334'],['33.33','33.33','33.34']],['WEIGHTED',['1','2','3'],['16.67','33.33','50.00']]]) {
        await cdp('Page.navigate',{url:origin+`/groups/${id}/expenses/new`}); await until('!!document.getElementById("expense-total")');
        await input('expense-description',method+' receipt'); await input('expense-total','100'); await select('split-method',method);
        for(let index=0;index<memberIds.length;index++) await input('split-'+memberIds[index],values[index]);
        await checkLayout(method.toLowerCase()+'-form'); await button('Save expense'); await until('location.pathname.startsWith("/expenses/") && !location.pathname.endsWith("/edit") && document.querySelector("main h1")?.textContent === "'+method+' receipt"');
        const newId=await evaluate('Number(location.pathname.split("/")[2])'); assert.deepEqual((await api('GET','/expenses/'+newId,undefined,ownerToken)).body.shares.map(s=>s.amount),expected);
      }
      phase = 'filtered activity and reload';
      await cdp('Page.navigate',{url:origin+`/activity?groupId=${id}`}); await until('!!document.getElementById("activity-type") && !!document.querySelector(".activity-list")');
      await select('activity-type','EXPENSE_EDITED'); await select('activity-member',String(memberIds[0])); await button('Apply filters'); await until('document.querySelectorAll(".activity-list li").length === 3');
      await cdp('Page.reload'); await until('document.querySelectorAll(".activity-list li").length === 3'); await checkLayout('filtered-activity');
      await select('activity-type','EXPENSE_VOIDED'); await button('Apply filters'); await until('document.querySelectorAll(".activity-list li").length === 1');
      phase = 'member edit controls and outsider denial';
      await login(people[1]); await cdp('Page.navigate',{url:origin+`/expenses/${expenseId}/edit`}); await until('document.querySelector("main")?.innerText.includes("This expense cannot be edited")'); assert.equal(await evaluate('!!document.querySelector("main form")'),false);
      const stranger={name:'Dan Test',email:'dan@example.com',password}; assert.equal((await api('POST','/auth/register',stranger)).status,201); await login(stranger);
      await cdp('Page.navigate',{url:origin+`/expenses/${expenseId}`}); await until('document.querySelector("main h1")?.textContent === "Expense unavailable"'); assert.equal(await evaluate('document.querySelector("main").innerText.includes("Server corrected dinner")'),false);
      assert.equal(browserErrors.length,0,JSON.stringify(browserErrors)); fs.writeFileSync(path.join(artifacts,'revisions-layout-results.json'),JSON.stringify(layouts,null,2));
      console.log('Revision browser walkthrough passed: exact edit with lost-response retry, confirmed repayment and reversed balances, immutable history, stale conflict/reload, void confirmation/reload, percentage and weighted creation, filtered activity, permissions, and responsive layouts.'); return;
    }
    if (settlementScenario) {
      const memberIds = actual.body.shares.map(s => s.userId);
      phase = 'sender repayment entry';
      await login(people[1]); await cdp('Page.navigate', { url: origin + `/groups/${id}/repayments` });
      await until('!!document.getElementById("repayment-amount") && !!document.querySelector(".items button")');
      await button('Use amount'); await until('document.getElementById("repayment-amount")?.value === "300.00"');
      await checkLayout('repayments');
      dropNextRepaymentResponse = true; await button('Record repayment'); await until('!!document.querySelector("main [role=alert]")');
      assert.equal((await api('GET', `/groups/${id}/settlements`, undefined, friend.body.token)).body.totalItems, 1);
      await button('Record repayment'); await until('location.pathname.startsWith("/settlements/") && document.querySelector("main").innerText.includes("Waiting for the recipient")');
      const repaymentId = await evaluate('Number(location.pathname.split("/")[2])');
      assert.equal(await evaluate('!!document.querySelector(".actions")'), false);
      let balances = await api('GET', `/groups/${id}/balances`, undefined, ownerToken);
      assert.deepEqual(balances.body.members.map(m => m.balance), ['600.00', '-300.00', '-300.00']);
      assert.equal((await api('GET', `/groups/${id}/settlements`, undefined, ownerToken)).body.totalItems, 1);
      phase = 'recipient confirmation';
      await login(people[0]); await cdp('Page.navigate', { url: origin + '/settlements/' + repaymentId }); await until('!!document.querySelector(".actions")');
      await button('Confirm receipt'); await until('!!document.querySelector("app-confirmation-panel")');
      await checkLayout('confirmation');
      await evaluate('document.querySelector("app-confirmation-panel button").click()'); await until('document.querySelector("main")?.innerText.includes("Receipt confirmed")');
      await cdp('Page.reload'); await until('document.querySelector("main")?.innerText.includes("Receipt confirmed")');
      balances = await api('GET', `/groups/${id}/balances`, undefined, ownerToken);
      assert.deepEqual(balances.body.members.map(m => m.balance), ['300.00', '0.00', '-300.00']); assert.equal(balances.body.totalBalance, '0.00');
      await cdp('Page.navigate', { url: origin + `/groups/${id}/balances` }); await until('!!document.querySelector(".repayment-entries a")');
      assert.equal(await evaluate('document.querySelector(".repayment-entries").innerText.includes("-₹300.00")'), true);
      await checkLayout('repayment-balances');
      phase = 'rejection and pending warning';
      await login(people[2]); await cdp('Page.navigate', { url: origin + `/groups/${id}/repayments` }); await until('!!document.getElementById("repayment-amount")');
      await input('repayment-amount', '100'); await button('Record repayment'); await until('location.pathname.startsWith("/settlements/") && document.querySelector("main")?.innerText.includes("Waiting for the recipient")');
      const rejectedId = await evaluate('Number(location.pathname.split("/")[2])');
      await login(people[0]); await cdp('Page.navigate', { url: origin + `/groups/${id}/repayments` }); await until('document.querySelector("main")?.innerText.includes("pending repayments total")');
      await cdp('Page.navigate', { url: origin + '/settlements/' + rejectedId }); await until('!!document.querySelector(".actions")');
      await button('Reject record'); await until('!!document.querySelector("app-confirmation-panel")'); await evaluate('document.querySelector("app-confirmation-panel button").click()');
      await until('document.querySelector("main")?.innerText.includes("recipient rejected this record")');
      assert.deepEqual((await api('GET', `/groups/${id}/balances`, undefined, ownerToken)).body.members.map(m => m.balance), ['300.00', '0.00', '-300.00']);
      phase = 'activity history and pagination';
      await cdp('Page.navigate', { url: origin + `/activity?groupId=${id}` }); await until('document.querySelectorAll(".activity-list li").length === 5');
      assert.equal(await evaluate('document.querySelector("main").innerText.includes("confirmed a repayment")'), true);
      assert.equal(await evaluate('document.querySelector("main").innerText.includes("rejected a repayment")'), true); await checkLayout('activity');
      for (let i = 0; i < 10; i++) assert.equal((await api('POST', `/groups/${id}/expenses`, { requestId: crypto.randomUUID(), description: 'Activity bill ' + i,
        category: 'OTHER', total: '1.00', currency: 'INR', expenseDate: '2026-10-06', payerId: memberIds[0], participantIds: [memberIds[0]] }, ownerToken)).status, 201);
      await cdp('Page.reload'); await until('document.querySelectorAll(".activity-list li").length === 10'); await button('Next'); await until('document.querySelectorAll(".activity-list li").length === 5');
      await cdp('Page.reload'); await until('document.querySelectorAll(".activity-list li").length === 5');
      phase = 'repayment outsider denial'; const stranger = { name: 'Dan Test', email: 'dan@example.com', password };
      assert.equal((await api('POST', '/auth/register', stranger)).status, 201); await login(stranger);
      await cdp('Page.navigate', { url: origin + '/settlements/' + repaymentId }); await until('document.querySelector("main")?.innerText.includes("Repayment unavailable") && !!document.querySelector("main [role=alert]")');
      assert.equal(await evaluate('document.querySelector("main").innerText.includes("Bob Test")'), false);
      assert.equal(browserErrors.length, 0, JSON.stringify(browserErrors));
      fs.writeFileSync(path.join(artifacts, 'settlements-layout-results.json'), JSON.stringify(layouts, null, 2));
      console.log('Repayment browser walkthrough passed: real sender entry and lost-response retry, recipient confirmation/rejection, exact balance changes, confirmed explanation links, pending warning, activity/pagination/reload, outsider denial, and responsive layouts.');
      return;
    }
    if (balanceScenario) {
      phase = 'initial group balances';
      const balances = await api('GET', `/groups/${id}/balances`, undefined, ownerToken);
      assert.equal(balances.status, 200); assert.deepEqual(balances.body.members.map(m => m.balance), ['600.00', '-300.00', '-300.00']);
      assert.equal(balances.body.totalBalance, '0.00');
      await cdp('Page.navigate', { url: origin + `/groups/${id}/balances` });
      await until('document.querySelectorAll(".balance-list li").length === 3 && !!document.querySelector(".entry-list a")');
      assert.equal(await evaluate('document.querySelector(".entry-list a").getAttribute("href")'), '/expenses/' + expenseId);
      await checkLayout('balances');
      phase = 'member explanation';
      await login(people[1]); await cdp('Page.navigate', { url: origin + `/groups/${id}/balances` });
      await until('document.querySelector("#balance-member")?.selectedOptions[0]?.text === "Bob Test" && !!document.querySelector(".entry-list")');
      assert.equal(await evaluate('document.querySelector(".entry-list").innerText.includes("-₹300.00")'), true);
      phase = 'separate group summary';
      const other = await api('POST', '/groups', { name: 'Shared home' }, ownerToken); assert.equal(other.status, 201);
      const otherId = other.body.group.id;
      const invitation = await api('POST', `/groups/${otherId}/invitations`, { email: people[1].email }, ownerToken);
      assert.equal((await api('POST', `/invitations/${invitation.body.id}/accept`, {}, friend.body.token)).status, 200);
      const expenseBody = (description, total, payerId, participantIds) => ({ requestId: crypto.randomUUID(), description, total, payerId, participantIds, category: 'OTHER', currency: 'INR', expenseDate: '2026-10-06' });
      assert.equal((await api('POST', `/groups/${otherId}/expenses`, expenseBody('Home bill', '1000.00', balances.body.members[1].userId, balances.body.members.slice(0, 2).map(m => m.userId)), ownerToken)).status, 201);
      await login(people[0]); await evaluate(`document.querySelector('nav a[href="/dashboard"]').click()`);
      await until('document.querySelectorAll(".summary-grid .card").length === 3');
      const texts = await evaluate('[...document.querySelectorAll(".summary-grid .card")].map(e => e.innerText)');
      assert(texts[0].includes('₹500.00')); assert(texts[1].includes('₹600.00')); assert(texts[2].includes('₹100.00'));
      await checkLayout('dashboard');
      phase = 'offset expense and explanation pagination';
      assert.equal((await api('POST', `/groups/${id}/expenses`, expenseBody('Bob paid dinner', '900.00', balances.body.members[1].userId, balances.body.members.map(m => m.userId)), ownerToken)).status, 201);
      const offset = await api('GET', `/groups/${id}/balances`, undefined, ownerToken);
      assert.deepEqual(offset.body.members.map(m => m.balance), ['300.00', '300.00', '-600.00']);
      for (let i = 0; i < 10; i++) assert.equal((await api('POST', `/groups/${id}/expenses`, expenseBody('Personal share ' + i, '1.00', balances.body.members[0].userId, [balances.body.members[0].userId]), ownerToken)).status, 201);
      await cdp('Page.navigate', { url: origin + `/groups/${id}/balances` }); await until('document.querySelectorAll(".entry-list li").length === 10');
      await button('Next'); await until('document.querySelectorAll(".entry-list li").length === 2');
      await cdp('Page.reload'); await until('document.querySelectorAll(".entry-list li").length === 2');
      phase = 'archived balances and summary';
      assert.equal((await api('POST', `/groups/${id}/archive`, {}, ownerToken)).status, 200);
      await cdp('Page.reload'); await until('document.querySelector("main")?.innerText.includes("This group is archived")');
      await evaluate(`document.querySelector('nav a[href="/dashboard"]').click()`); await until('document.querySelector(".balance-list")?.innerText.includes("Archived")');
      const archivedSummary = await api('GET', '/dashboard/summary', undefined, ownerToken);
      assert.equal(archivedSummary.body.currencies[0].owed, '500.00'); assert.equal(archivedSummary.body.currencies[0].receivable, '300.00');
      phase = 'balance outsider denial';
      const stranger = { name: 'Dan Test', email: 'dan@example.com', password };
      assert.equal((await api('POST', '/auth/register', stranger)).status, 201); await login(stranger);
      await cdp('Page.navigate', { url: origin + `/groups/${id}/balances` }); await until('document.querySelector("main")?.innerText.includes("Group not found")');
      assert.equal(await evaluate('document.querySelector("main").innerText.includes("Alice Test")'), false);
      assert.equal(browserErrors.length, 0, JSON.stringify(browserErrors));
      fs.writeFileSync(path.join(artifacts, 'balances-layout-results.json'), JSON.stringify(layouts, null, 2));
      console.log('Balance browser walkthrough passed: 900 example, member explanations with real expense links, separate cross-group owed/receivable, offset expense, pagination/reload, archive, outsider denial, and responsive dashboard/balances.');
      return;
    }
    phase = 'rounding and lost response retry';
    await cdp('Page.navigate', { url: origin + `/groups/${id}/expenses/new` }); await until('!!document.getElementById("expense-total")');
    await input('expense-description', 'Rounded snack'); await input('expense-total', '100');
    await until('document.querySelector(".share-list")?.textContent.includes("33.34")');
    dropNextExpenseResponse = true; await button('Save expense'); await until('!!document.querySelector("main [role=alert]")');
    assert.equal((await api('GET', `/groups/${id}/expenses`, undefined, ownerToken)).body.totalItems, 2);
    await button('Save expense'); await until('location.pathname.startsWith("/expenses/") && document.querySelector("main h1")?.textContent === "Rounded snack"');
    const roundedId = await evaluate('Number(location.pathname.split("/")[2])');
    assert.deepEqual((await api('GET', '/expenses/' + roundedId, undefined, ownerToken)).body.shares.map(s => s.amount), ['33.34', '33.33', '33.33']);
    assert.equal((await api('GET', `/groups/${id}/expenses`, undefined, ownerToken)).body.totalItems, 2);
    phase = 'member read and departure gate';
    await login(people[1]); await cdp('Page.navigate', { url: origin + '/expenses/' + roundedId }); await until('document.querySelector("main h1")?.textContent === "Rounded snack"');
    assert.equal((await api('POST', `/groups/${id}/leave`, {}, friend.body.token)).status, 409);
    phase = 'outsider denial';
    const stranger = { name: 'Dan Test', email: 'dan@example.com', password };
    assert.equal((await api('POST', '/auth/register', stranger)).status, 201);
    await login(stranger); await cdp('Page.navigate', { url: origin + '/expenses/' + expenseId });
    await until('document.querySelector("main h1")?.textContent === "Expense unavailable"');
    assert.equal(await evaluate('document.querySelector("main").innerText.includes("Dinner for three")'), false);
    phase = 'pagination and expense list layouts';
    await login(people[0]);
    for (let i = 0; i < 10; i++) assert.equal((await api('POST', `/groups/${id}/expenses`, { requestId: crypto.randomUUID(), description: 'Bill ' + i,
      category: 'OTHER', total: '1.00', currency: 'INR', expenseDate: '2026-10-06', payerId: actual.body.expense.payerId,
      participantIds: actual.body.shares.map(s => s.userId) }, ownerToken)).status, 201);
    await cdp('Page.navigate', { url: origin + `/expenses?groupId=${id}` }); await until('document.querySelectorAll(".expense-list li").length === 10');
    await checkLayout('list'); await button('Next'); await until('document.querySelectorAll(".expense-list li").length === 2');
    await cdp('Page.reload'); await until('document.querySelectorAll(".expense-list li").length === 2');
    phase = 'archive history';
    assert.equal((await api('POST', `/groups/${id}/archive`, {}, ownerToken)).status, 200);
    await cdp('Page.reload'); await until('document.querySelector("main")?.innerText.includes("read-only history")');
    assert.equal(await evaluate(`!!document.querySelector('a[href="/groups/${id}/expenses/new"]')`), false);
    assert.equal(browserErrors.length, 0, JSON.stringify(browserErrors));
    fs.writeFileSync(path.join(artifacts, 'expenses-layout-results.json'), JSON.stringify(layouts, null, 2));
    console.log('Expense browser walkthrough passed: three real members, exact/rounded shares, lost-response retry without duplicates, reload, member read, outsider denial, pagination, departure gate, archive history, and responsive layouts.');
    return;
  }
  phase = 'owner invitation';
  assert.equal((await api('GET', '/groups/' + id, undefined, friend.body.token)).status, 404);
  assert.equal((await api('GET', '/groups/' + id, undefined, outsider.body.token)).status, 404);
  await input('invite-email', people[1].email); await evaluate('document.getElementById("invite-email").form.requestSubmit()');
  await until('!!document.querySelector(".pending-list")');
  assert.equal((await api('GET', '/groups/' + id, undefined, friend.body.token)).status, 404);
  phase = 'friend acceptance';
  await login(people[1]); await button('Accept');
  await until('location.pathname === "/groups/" + ' + id + ' && !!document.querySelector(".member-list")');
  assert.equal(await evaluate('document.querySelectorAll(".member-list > li").length'), 2);
  await cdp('Page.reload'); await until('document.querySelectorAll(".member-list > li").length === 2');
  assert.equal(await evaluate('!!document.getElementById("invite-email")'), false);
  const layouts = [];
  phase = 'member layouts';
  for (const width of [320, 375, 760, 1280]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 760 }); await pause(100);
    const scrollWidth = await evaluate('document.documentElement.scrollWidth'); assert(scrollWidth <= width, 'Group overflow at ' + width);
    layouts.push({ page: 'member detail', width, scrollWidth });
    if ([375, 1280].includes(width)) {
      const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.writeFileSync(path.join(artifacts, 'group-member-' + width + '.png'), Buffer.from(screenshot.data, 'base64'));
    }
  }
  phase = 'owner layouts';
  await login(people[0]); await openGroup(id, 'Weekend getaway');
  for (const width of [320, 375, 760, 1280]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 760 }); await pause(100);
    const scrollWidth = await evaluate('document.documentElement.scrollWidth'); assert(scrollWidth <= width, 'Owner detail overflow at ' + width);
    layouts.push({ page: 'owner detail', width, scrollWidth });
    if ([375, 1280].includes(width)) {
      const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.writeFileSync(path.join(artifacts, 'group-owner-' + width + '.png'), Buffer.from(screenshot.data, 'base64'));
    }
  }
  phase = 'rename and decline';
  await button('Edit details'); await input('edit-name', 'Weekend with friends'); await button('Save details');
  await until('document.querySelector("main h1")?.textContent === "Weekend with friends"');
  await input('invite-email', people[2].email); await evaluate('document.getElementById("invite-email").form.requestSubmit()');
  await until('document.querySelector(".pending-list")?.textContent.includes("cara@example.com")');
  await login(people[2]); await button('Decline'); await until('!document.querySelector(".invitation")');
  assert.equal((await api('GET', '/groups/' + id, undefined, outsider.body.token)).status, 404);
  phase = 'transfer and leave';
  await login(people[0]); await openGroup(id, 'Weekend with friends');
  await button('Make owner'); await until('!!document.querySelector("app-confirmation-panel")');
  await evaluate('document.querySelector("app-confirmation-panel button").click()');
  await until('!document.getElementById("invite-email") && document.body.innerText.includes("Ownership transferred")');
  await button('Leave group'); await evaluate('document.querySelector("app-confirmation-panel button").click()');
  await until('location.pathname === "/groups" && !!document.querySelector(".list-heading")');
  assert.equal(await evaluate('document.querySelectorAll(".group-card").length'), 0);
  phase = 'archive';
  await login(people[1]); await openGroup(id, 'Weekend with friends');
  await button('Archive group'); await evaluate('document.querySelector("app-confirmation-panel button").click()');
  await until('document.body.innerText.includes("This group is archived")');
  assert.equal(await evaluate('!!document.getElementById("invite-email")'), false);
  await evaluate('document.querySelector(".back-link").click()'); await until('location.pathname === "/groups" && !!document.querySelector(".list-heading")');
  assert.equal(await evaluate('document.querySelectorAll(".group-card").length'), 0);
  await evaluate('document.querySelector(".checkbox input").click()'); await until('document.querySelectorAll(".group-card").length === 1');
  assert.equal(browserErrors.length, 0, 'Browser errors: ' + JSON.stringify(browserErrors));
  fs.writeFileSync(path.join(artifacts, 'groups-layout-results.json'), JSON.stringify(layouts, null, 2));
  console.log('Group browser walkthrough passed: real login, creation, invitations, accept/decline, reload persistence, rename, ownership transfer, leave, archive, outsider denial, and mobile/desktop layouts.');
})().catch(error => { console.error(phase + ': ' + error.message + (error.cause ? ' (' + error.cause.message + ')' : '')); process.exitCode = 1; }).finally(async () => {
  if (cdp && ws?.readyState === WebSocket.OPEN) { try { await cdp('Browser.close'); } catch {} }
  if (ws) ws.close(); if (browser) browser.kill();
  if (java && java.exitCode === null) {
    const stopped = new Promise(resolve => java.once('exit', resolve)); java.kill(); await stopped;
  }
  server.close();
});
