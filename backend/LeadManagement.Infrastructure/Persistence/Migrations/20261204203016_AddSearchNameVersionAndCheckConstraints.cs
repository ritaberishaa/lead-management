using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LeadManagement.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Adds the search name and version columns and the CHECK constraints.
    /// </summary>
    /// <remarks>
    /// SQLite cannot add a CHECK constraint to an existing table, so EF Core rebuilds "Leads"
    /// (copy into a new table, drop, rename). That needs "PRAGMA foreign_keys = 0", which SQLite
    /// does not allow inside a transaction, so EF Core logs warning 20410 and applies this migration
    /// in three transactions instead of one. If the process is killed between them, the database is
    /// left half-migrated: restore a backup (or, for the demo database, delete the file and restart).
    /// </remarks>
    public partial class AddSearchNameVersionAndCheckConstraints : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "NormalizedFullName",
                table: "Leads",
                type: "TEXT",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            // Existing leads start at version 1, like new ones (CK_Leads_Version_Positive below).
            migrationBuilder.AddColumn<int>(
                name: "Version",
                table: "Leads",
                type: "INTEGER",
                nullable: false,
                defaultValue: 1);

            // Backfill for existing leads. SQLite's lower() only lowercases A-Z, so names with other
            // uppercase letters ("Ë", "Ç") are recomputed in .NET right after this migration runs:
            // see DatabaseInitializer.NormalizeExistingNamesAsync.
            migrationBuilder.Sql("UPDATE \"Leads\" SET \"NormalizedFullName\" = lower(trim(\"FullName\"));");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_FullName_NotBlank",
                table: "Leads",
                sql: "trim(\"FullName\") <> ''");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_NormalizedEmail_NotEmpty",
                table: "Leads",
                sql: "\"NormalizedEmail\" <> ''");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_NormalizedPhone_NotEmpty",
                table: "Leads",
                sql: "\"NormalizedPhone\" <> ''");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_Source_Valid",
                table: "Leads",
                sql: "\"Source\" IN ('Website', 'Facebook', 'Google', 'Referral')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_Status_Valid",
                table: "Leads",
                sql: "\"Status\" IN ('New', 'InProgress', 'Won', 'Lost')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_Value_Range",
                table: "Leads",
                sql: "\"Value\" BETWEEN 0 AND 99999999999");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Leads_Version_Positive",
                table: "Leads",
                sql: "\"Version\" > 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_FullName_NotBlank",
                table: "Leads");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_NormalizedEmail_NotEmpty",
                table: "Leads");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_NormalizedPhone_NotEmpty",
                table: "Leads");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_Source_Valid",
                table: "Leads");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_Status_Valid",
                table: "Leads");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_Value_Range",
                table: "Leads");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Leads_Version_Positive",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "NormalizedFullName",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "Version",
                table: "Leads");
        }
    }
}
