# Git for beginners

A complete beginner's guide, with examples from your BillSplitter project.
Read one part at a time and try every example in your terminal. Reading alone won't make it stick.

**Contents**

1. [What is Git and why use it?](#1-what-is-git-and-why-use-it)
2. [The 5 ideas you must understand](#2-the-5-ideas-you-must-understand)
3. [One-time setup](#3-one-time-setup)
4. [The daily workflow: status, add, commit](#4-the-daily-workflow-status-add-commit)
5. [Looking at history and changes: log, diff, show](#5-looking-at-history-and-changes-log-diff-show)
6. [Undoing things](#6-undoing-things)
7. [Branches](#7-branches)
8. [Merging and merge conflicts](#8-merging-and-merge-conflicts)
9. [Stash: put work aside temporarily](#9-stash-put-work-aside-temporarily)
10. [.gitignore: files Git should never track](#10-gitignore-files-git-should-never-track)
11. [GitHub and remotes: push, pull, clone](#11-github-and-remotes-push-pull-clone)
12. [Git inside VS Code](#12-git-inside-vs-code)
13. [Good habits](#13-good-habits)
14. [Cheat sheet](#14-cheat-sheet)
15. [Practice exercises](#15-practice-exercises)

---

## 1. What is Git and why use it?

**Git is a version control system.** It records snapshots of your project over time, so you can see what changed, when, and why, and go back to any earlier version.
    
### Life without Git

You've probably done something like this before:

```
BillSplitter/
BillSplitter-backup/
BillSplitter-final/
BillSplitter-final-v2/
BillSplitter-final-v2-WORKING/
bill-splitter-backend.zip      ← you actually have this one!
```

Problems with that approach:
- You can't tell **what** changed between copies.
- You don't remember **why** you changed it.
- Copies waste space, and you don't know which one is "real".
- Working with another person means emailing zip files back and forth.

### What Git gives you

| Problem | How Git solves it |
|---|---|
| "I broke something and want yesterday's version back" | Every commit is a save point you can return to |
| "What did I change?" | `git diff` shows the exact lines added or removed |
| "Why is this code like this?" | Every commit has a message explaining it |
| "I want to try an idea without risking the working app" | **Branches**: a separate copy of history to experiment on |
| "My laptop died" | Push to **GitHub** and the code is backed up online |
| "Two people working on the same project" | Git **merges** their work together |
| "Employers want to see my work" | A GitHub profile with real commit history |

**Git vs GitHub:** these are two different things.
- **Git** is a program on your computer. It works completely offline.
- **GitHub** is a website that stores Git repositories online, for backup, sharing and teamwork.

You can use Git without GitHub. You can't use GitHub without Git.

---

## 2. The 5 ideas you must understand

### Idea 1: Repository (repo)

A folder that Git is tracking. Running `git init` creates a hidden **`.git`** folder inside it, and that's where Git stores all the history.

```
BillSplitter/
├── .git/                 ← Git's database (never edit by hand)
├── bill-splitter-backend/
├── bill-splitter-frontend/
└── README.md
```

Delete `.git` and your files stay, but all the history is gone.

### Idea 2: The three areas

This is the **most important idea in Git**:

```
┌──────────────────┐   git add    ┌──────────────────┐  git commit  ┌──────────────────┐
│  WORKING FOLDER  │ ───────────► │  STAGING AREA    │ ───────────► │  REPOSITORY      │
│                  │              │  (the "box")     │              │  (history)       │
│ files you edit   │              │ changes chosen   │              │ saved snapshots  │
│ in VS Code       │              │ for next commit  │              │ in .git/         │
└──────────────────┘              └──────────────────┘              └──────────────────┘
        ▲                                                                   │
        └──────────────────── git restore / git switch ────────────────────┘
```

- **Working folder:** your files as they are right now. You edit here.
- **Staging area:** the changes you've *chosen* to include in the next snapshot. Think of packing a box.
- **Repository:** the saved snapshots (commits). Think of sealed, labelled boxes on a shelf.

### Idea 3: Commit

A **snapshot** of the staged files, plus:
- a unique ID (hash), e.g. `a305691`
- your name and email
- the date and time
- a message explaining the change
- a link to the previous commit (its "parent")

Commits form a chain:

```
a305691 ◄── ef03ce8 ◄── 9b1d2aa
(first)     (second)    (newest)
```

### Idea 4: Branch

A branch is a **movable label (bookmark) pointing at one commit**. When you commit on a branch, that label moves forward to the new commit. Other branches don't move.

```
a305691 ──► ef03ce8
   ▲            ▲
  main       practice
```

### Idea 5: HEAD

**HEAD** means *"where you are right now"*. It normally points to the branch you're on.

```
* practice   ← the * in "git branch" shows where HEAD is
```

When you `git switch main`, HEAD moves to `main`, and Git changes your files to match `main`'s latest commit.

---

## 3. One-time setup

You've already done this:

```powershell
git config --global user.name "Vasu3103"
git config --global user.email "your-email@example.com"
```

Useful extra settings:

```powershell
git config --global init.defaultBranch main   # new repos start with "main" instead of "master"
git config --global core.editor "code --wait" # use VS Code when Git needs you to write text
git config --list                             # show all your settings
```

---

## 4. The daily workflow: status, add, commit

You'll use these three commands every day:

```
edit files  →  git status  →  git add  →  git commit  →  repeat
```

### `git status`: where am I, and what changed?

```powershell
git status
```

Examples of what it can show:

```
On branch practice
nothing to commit, working tree clean       ← everything is saved
```

```
On branch practice
Changes not staged for commit:
        modified:   README.md               ← you edited it, but haven't added it
Untracked files:
        NOTES.md                            ← a new file Git has never seen
```

```
Changes to be committed:
        modified:   README.md               ← it's staged (in the box), ready to commit
```

**Rule:** run `git status` before and after everything. It's free and it prevents mistakes.

### `git add`: choose what goes in the next commit

```powershell
git add README.md                  # one file
git add NOTES.md README.md         # several files
git add bill-splitter-frontend/    # a whole folder
git add .                          # everything that changed in the current folder
```

`git add .` is convenient, but **always run `git status` first** so you know what "everything" includes.

### `git commit`: save the snapshot

```powershell
git commit -m "Add day 1 notes"
```

`-m` is the message. Write it as a short sentence describing **what the commit does**:

| Good | Bad |
|---|---|
| `Add expense count endpoint` | `changes` |
| `Fix login redirect after token expiry` | `fixed stuff` |
| `Show owned group count on groups page` | `asdf` |

### Full example

```powershell
# 1. Edit NOTES.md in VS Code, then:
git status                         # NOTES.md shows as untracked/modified
git add NOTES.md
git status                         # NOTES.md shows under "Changes to be committed"
git commit -m "Add day 1 notes"
git status                         # "nothing to commit, working tree clean"
```

---

## 5. Looking at history and changes: log, diff, show

### `git log`: list of commits

```powershell
git log                    # full details
git log --oneline          # one line per commit (most useful)
git log --oneline --graph --all   # draws branches as a picture
git log -3                 # only the last 3 commits
git log -- README.md       # only commits that changed README.md
```

Example:

```
ef03ce8 (HEAD -> practice) Experiment: break README
a305691 (main) Initial commit: BillSplitter steps 1-6
```

Press **`q`** to exit if the log opens in a scrolling viewer.

### `git diff`: what exactly changed?

```powershell
git diff                   # changes you have NOT staged yet
git diff --staged          # changes you HAVE staged (what will be committed)
git diff main practice     # differences between two branches
```

Example output:

```diff
--- a/README.md
+++ b/README.md
@@ -97,3 +97,4 @@
 [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) and [AUTHENTICATION.md](AUTHENTICATION.md).
+BROKEN LINE FROM PRACTICE
```

Lines starting with `+` were **added**. Lines starting with `-` were **removed**.

### `git show`: look at one commit

```powershell
git show ef03ce8           # the message plus the full diff of that commit
git show --stat ef03ce8    # only the list of files changed
```

---

## 6. Undoing things

Pick the right tool based on **where** the change is:

| Situation | Command |
|---|---|
| I edited a file and want to throw away the edit (not added yet) | `git restore README.md` |
| Throw away **all** unstaged edits | `git restore .` |
| I ran `git add` by mistake (but want to keep the edit) | `git restore --staged README.md` |
| My last commit's message is wrong, or I forgot a file | `git commit --amend` |
| Undo a commit **safely** by creating a new "opposite" commit | `git revert <id>` |
| Move the branch back to an older commit | `git reset` (see below) |
| "I lost a commit, help!" | `git reflog` |

### `git restore`: discard edits

```powershell
Add-Content README.md "oops"
git status                 # README.md modified
git restore README.md
git status                 # clean again, "oops" is gone
```

⚠️ This **permanently deletes** your unsaved edits. Git can't bring back something that was never committed.

### `git restore --staged`: unstage without losing the edit

```powershell
git add README.md
git restore --staged README.md   # taken out of the box, but the edit is still in the file
```

### `git commit --amend`: fix the last commit

```powershell
git commit -m "Add notse"                # typo!
git commit --amend -m "Add notes"        # replaces the last commit's message
```

Forgot a file?

```powershell
git add forgotten-file.md
git commit --amend --no-edit             # adds it to the last commit, keeps the message
```

⚠️ Only amend commits you **haven't pushed** to GitHub yet.

### `git revert`: the safe undo

Creates a **new** commit that does the opposite of an old one. History is kept, so this is the safe choice once you've shared your work.

```powershell
git revert ef03ce8
```

```
a305691 ──► ef03ce8 (added line) ──► 4c9a1f0 (Revert: removed line)
```

### `git reset`: move the branch label backwards

```powershell
git reset --soft  HEAD~1   # undo the last commit; changes stay STAGED
git reset         HEAD~1   # undo the last commit; changes stay in your files (unstaged)
git reset --hard  HEAD~1   # undo the last commit AND delete its changes ⚠️
git reset --hard  main     # make this branch identical to main ⚠️
```

`HEAD~1` means "one commit before where I am now". `HEAD~2` means two before, and so on.

| Option | Commit removed? | Changes kept in files? |
|---|---|---|
| `--soft` | ✔ | ✔ (staged) |
| (default, `--mixed`) | ✔ | ✔ (unstaged) |
| `--hard` | ✔ | ❌ deleted |

**Rule:** use `reset` only on your own commits that you haven't pushed. Use `revert` for anything shared.

### `git reflog`: your safety net

Git keeps a diary of everywhere HEAD has been, **including commits you "deleted"** with `reset --hard`:

```powershell
git reflog
```

```
a305691 HEAD@{0}: reset: moving to main
ef03ce8 HEAD@{1}: commit: Experiment: break README     ← the "lost" commit
a305691 HEAD@{2}: checkout: moving from main to practice
```

To get it back:

```powershell
git reset --hard ef03ce8
```

**In Git, committed work is very hard to lose.** Uncommitted work is easy to lose, so commit often.

---

## 7. Branches

### Why branches?

- `main` = your working, trusted version.
- Every new feature or experiment gets **its own branch**.
- If the experiment works, **merge** it into `main`. If it fails, **delete** the branch.

```
                ┌──► c1 ──► c2   (feature/expense-count)
                │
a305691 ────────┴──────────────── main stays safe
```

### Commands

```powershell
git branch                         # list branches (* = current)
git branch -v                      # list with each branch's latest commit
git branch feature/expense-count   # create a branch (but stay where you are)
git switch feature/expense-count   # move to it
git switch -c feature/about-page   # create AND move in one step
git switch main                    # go back to main
git branch -d feature/about-page   # delete a branch that has been merged
git branch -D feature/about-page   # force-delete, even if not merged ⚠️
git branch -m new-name             # rename the current branch
```

`git checkout` is the older command that does the same as `git switch` (and more). You'll see it in tutorials: `git checkout -b x` is the same as `git switch -c x`.

### What happens to your files when you switch?

Git **changes the files in your folder** to match the branch you switch to. It's the same folder, but different content. That's why the broken README line appeared and disappeared.

⚠️ If you have **uncommitted** changes, Git may refuse to switch:

```
error: Your local changes to the following files would be overwritten by checkout:
        README.md
Please commit your changes or stash them before you switch branches.
```

Fix: `git commit` them, `git stash` them (section 9), or `git restore` them.

### Branch naming conventions

```
feature/expense-count
fix/login-redirect
practice/day-3
```

---

## 8. Merging and merge conflicts

### Merging

When a feature branch is finished, bring its commits into `main`:

```powershell
git switch main                    # go to the branch that should RECEIVE the changes
git merge feature/expense-count    # bring the feature's commits in
git branch -d feature/expense-count  # clean up
```

**Fast-forward merge:** if `main` hasn't changed since you branched off, Git just moves the `main` label forward:

```
Before:  a305691 (main) ──► c1 ──► c2 (feature)
After:   a305691 ──► c1 ──► c2 (main, feature)
```

**Three-way merge:** if both branches have new commits, Git creates a **merge commit** that joins them:

```
            ┌──► c1 ──► c2 ──┐ (feature)
a305691 ────┤                ├──► M (main)
            └──► m1 ─────────┘
```

### Merge conflicts

A conflict happens when **both branches changed the same lines** of the same file, and Git can't decide which version to keep. Don't panic, because it's normal.

Git marks the file like this:

```
<<<<<<< HEAD
Welcome to BillSplitter
=======
Welcome to Bill Splitter App
>>>>>>> feature/rename
```

- Between `<<<<<<< HEAD` and `=======` is **your current branch's** version.
- Between `=======` and `>>>>>>>` is the **incoming branch's** version.

**To resolve it:**

1. Open the file and edit it to the final text you want. **Delete all three marker lines.**
   ```
   Welcome to BillSplitter App
   ```
2. Stage and commit:
   ```powershell
   git add README.md
   git commit -m "Merge feature/rename"
   ```

Changed your mind mid-merge? Run `git merge --abort` to go back to how things were before.

VS Code highlights conflicts and shows buttons: **Accept Current**, **Accept Incoming**, **Accept Both**. You'll practise this in exercise 4.

---

## 9. Stash: put work aside temporarily

You're halfway through something and need to switch branches, but you don't want to commit unfinished work yet:

```powershell
git stash                  # saves your uncommitted changes and cleans the folder
git switch main            # do something else...
git switch practice
git stash pop              # bring your changes back
```

```powershell
git stash list             # see all stashes
git stash push -m "half-done badge component"   # stash with a label
git stash drop             # throw away the latest stash
```

---

## 10. .gitignore: files Git should never track

A `.gitignore` file lists patterns of files Git should ignore. Your project has three:

```
BillSplitter/.gitignore                         → *.zip
bill-splitter-backend/.gitignore                → application-local.properties, .m2/, .backups/, target/ ...
bill-splitter-frontend/.gitignore               → node_modules/, .angular/cache, .verification/ ...
```

### Pattern examples

```gitignore
*.zip                 # any file ending in .zip
node_modules/         # any folder named node_modules
/dist                 # only "dist" at the top of this folder
application-local.properties   # a specific file
*.log                 # all log files
!important.log        # exception: do track this one
```

### What should be ignored?

| Ignore | Why |
|---|---|
| Secrets (passwords, API keys, `.env`, `application-local.properties`) | Anyone who sees the repo could use them |
| Dependencies (`node_modules/`, `.m2/`) | Huge, and can be re-downloaded with `npm install` / `mvnw` |
| Build output (`target/`, `dist/`) | Generated from your code |
| Personal IDE settings, logs, OS files (`.idea/`, `*.log`, `Thumbs.db`) | Not part of the project |

⚠️ `.gitignore` only affects files **not yet tracked**. If you already committed a file, removing it from tracking needs:

```powershell
git rm --cached path/to/file     # stop tracking it (the file stays on disk)
git commit -m "Stop tracking file"
```

And if it was a **secret**, it's still in old commits. Change the password or secret immediately.

---

## 11. GitHub and remotes: push, pull, clone

A **remote** is a copy of your repository on another computer, usually GitHub.

```
Your computer                              GitHub
┌───────────────┐       git push        ┌───────────────┐
│ local repo    │ ────────────────────► │ remote repo   │
│               │ ◄──────────────────── │ ("origin")    │
└───────────────┘       git pull        └───────────────┘
```

### Connect your project to GitHub (when you're ready)

1. On github.com, create a **new, empty, private** repository (no README).
2. Then run:
   ```powershell
   git remote add origin https://github.com/<your-username>/BillSplitter.git
   git remote -v                  # check it's connected
   git push -u origin main        # upload main; -u remembers the link
   ```
3. After that, it's just:
   ```powershell
   git push                       # upload your new commits
   ```

### Other remote commands

```powershell
git clone https://github.com/<user>/<repo>.git   # download a repo for the first time
git pull                          # download new commits AND merge them into your branch
git fetch                         # download new commits but DON'T merge yet (just look)
git push -u origin practice       # upload another branch
```

### Before your first push

- Run `git status` and `git log` to check nothing secret was ever committed.
- Choose **Private** on GitHub unless you're sure the code is ready to be public.

---

## 12. Git inside VS Code

Everything above can also be done with buttons. Press **Ctrl+Shift+G** to open the **Source Control** panel:

| Terminal | VS Code |
|---|---|
| `git status` | The list of changed files in Source Control |
| `git diff` | Click a file to see a side-by-side diff |
| `git add file` | Hover a file → **+** |
| `git restore file` | Hover a file → **↶** (Discard Changes) |
| `git commit -m "..."` | Type the message → **✔ Commit** |
| `git switch` | Click the branch name in the bottom-left corner |
| Merge conflict | Buttons: Accept Current / Incoming / Both |

**Learn the terminal commands first.** The buttons are easy once you know what they do underneath, and the terminal works everywhere (servers, interviews, other editors).

---

## 13. Good habits

1. **`git status` before every commit.** Read the list.
2. **Small commits that do one thing each.** "Add MoneyBadge component" is better than "Week 4 stuff".
3. **Commit often.** Committed work is safe; uncommitted work is easy to lose.
4. **Never commit secrets.** Check `.gitignore` before the first `git add .`.
5. **Never experiment on `main`.** Create a branch.
6. **Don't rewrite shared history.** No `reset --hard` or `commit --amend` on commits already pushed.
7. **Write messages in the imperative mood:** "Add", "Fix", "Remove", not "Added stuff".

---

## 14. Cheat sheet

```
SETUP
  git config --global user.name "Name"     set your name
  git init                                 start tracking a folder
  git clone <url>                          download a repo

EVERYDAY
  git status                               what's changed?
  git add <file> / git add .               stage changes
  git commit -m "message"                  save a snapshot
  git log --oneline --graph --all          history picture
  git diff / git diff --staged             see changes

UNDO
  git restore <file>                       discard unstaged edits ⚠️
  git restore --staged <file>              unstage (keep the edit)
  git commit --amend                       fix the last commit (unpushed only)
  git revert <id>                          safe undo with a new commit
  git reset --hard <id>                    move the branch back, delete changes ⚠️
  git reflog                               find "lost" commits

BRANCHES
  git branch                               list
  git switch -c <name>                     create + switch
  git switch <name>                        switch
  git merge <name>                         merge <name> into current branch
  git branch -d <name>                     delete (merged)
  git merge --abort                        cancel a conflicted merge

STASH
  git stash / git stash pop                put aside / bring back

REMOTE
  git remote add origin <url>              connect to GitHub
  git push -u origin main                  first upload
  git push / git pull / git fetch          sync
```

---

## 15. Practice exercises

Do these in order, in your BillSplitter folder. Start every exercise with `git status`.

### Exercise 1: The basic cycle
1. Create `NOTES.md` with one line: `Day 1: learned Git basics`.
2. `git status` → `git add NOTES.md` → `git status` → `git commit -m "Add notes file"`.
3. `git log --oneline`. You should see your new commit.

### Exercise 2: See and undo changes
1. Add a line to `NOTES.md`. Run `git diff` and find your `+` line.
2. `git restore NOTES.md`. The line is gone.
3. Add the line again, `git add NOTES.md`, then `git restore --staged NOTES.md`. Run `git status`: the file is unstaged, but the edit is still there.
4. Commit it properly.

### Exercise 3: Branches
1. `git switch -c practice/branches`
2. Add `Experiment line` to `NOTES.md` and commit it.
3. `git switch practice` and look at `NOTES.md`: the line isn't there.
4. `git switch practice/branches`: the line is back.
5. `git log --oneline --graph --all`: draw what you see on paper.

### Exercise 4: Create and fix a merge conflict
1. `git switch practice`, then `git switch -c practice/conflict-a`. Change the **first line** of `NOTES.md` to `Title A`, then commit.
2. `git switch practice`, then `git switch -c practice/conflict-b`. Change the **same first line** to `Title B`, then commit.
3. `git switch practice`, `git merge practice/conflict-a` (works fine), then `git merge practice/conflict-b`. **CONFLICT!**
4. Open `NOTES.md`, pick a final title, and delete the markers. Then `git add NOTES.md` and `git commit`.
5. Delete the branches: `git branch -d practice/conflict-a practice/conflict-b practice/branches`.

### Exercise 5: Rescue a "lost" commit
1. Make a commit with any change to `NOTES.md`.
2. `git reset --hard HEAD~1`. The commit seems gone.
3. `git reflog`. Find its ID.
4. `git reset --hard <that-id>`. It's back.

### Exercise 6: Stash
1. Edit `NOTES.md` but **don't commit**.
2. Try `git switch main`. If Git refuses, read the error.
3. `git stash`, then `git switch main`, then `git switch practice`, then `git stash pop`. Your edit is back.

### Exercise 7: Check yourself
Answer without looking:
1. What are the three areas of Git?
2. What's the difference between `git restore` and `git restore --staged`?
3. When would you use `revert` instead of `reset`?
4. What does a branch actually point to?
5. What does `HEAD` mean?
6. Why does `git restore` lose work forever, but `git reset --hard` can be rescued with `reflog`?
