package com.example.bill_splitter_backend.groups;

import java.sql.DriverManager;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Run the same group permission/state/concurrency contract against PostgreSQL. */
@EnabledIfEnvironmentVariable(named = "POSTGRES_TEST_URL", matches = ".+")
class PostgresGroupsHttpTests extends GroupsHttpTests {
    private static final String schema = "groups_test_" + UUID.randomUUID().toString().replace("-", "");
    private static boolean created;

    @DynamicPropertySource
    static void postgres(DynamicPropertyRegistry properties) throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("POSTGRES_TEST_URL"),
            System.getenv("POSTGRES_TEST_USERNAME"), System.getenv("POSTGRES_TEST_PASSWORD")); var sql = connection.createStatement()) {
            sql.execute("CREATE SCHEMA " + schema); created = true;
        }
        String url = System.getenv("POSTGRES_TEST_URL");
        properties.add("spring.datasource.url", () -> url + (url.contains("?") ? "&" : "?") + "currentSchema=" + schema);
        properties.add("spring.datasource.username", () -> System.getenv("POSTGRES_TEST_USERNAME"));
        properties.add("spring.datasource.password", () -> System.getenv("POSTGRES_TEST_PASSWORD"));
        properties.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        properties.add("spring.flyway.schemas", () -> schema);
        properties.add("spring.flyway.default-schema", () -> schema);
    }

    @AfterAll static void cleanup() throws Exception {
        if (!created) return;
        try (var connection = DriverManager.getConnection(System.getenv("POSTGRES_TEST_URL"),
            System.getenv("POSTGRES_TEST_USERNAME"), System.getenv("POSTGRES_TEST_PASSWORD")); var sql = connection.createStatement()) {
            sql.execute("DROP SCHEMA " + schema + " CASCADE");
        }
    }
}
