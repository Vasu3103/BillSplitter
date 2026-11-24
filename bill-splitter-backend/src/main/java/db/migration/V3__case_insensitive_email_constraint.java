package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V3__case_insensitive_email_constraint extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        // PostgreSQL enforces case-insensitive uniqueness, including concurrent signup.
        // H2 lacks PostgreSQL's expression-index syntax; PostgreSQL migration tests
        // exercise this constraint against the actual database engine.
        if (context.getConnection().getMetaData().getDatabaseProductName().equals("PostgreSQL")) {
            try (var statement = context.getConnection().createStatement()) {
                statement.execute("CREATE UNIQUE INDEX users_email_case_unique ON users (lower(email))");
            }
        }
    }
}
