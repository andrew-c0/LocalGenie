use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// The speculative decoding settings a benchmark run loaded the model with, and whether the run
/// recorded its configuration at all. Null on runs made before this was recorded (`config_recorded`
/// stays null, so those runs show as unrecorded). SQLite takes one column change per ALTER TABLE, so
/// each column is its own step.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        for column in [
            ColumnDef::new(BenchmarkRuns::SpecType).string().to_owned(),
            ColumnDef::new(BenchmarkRuns::SpecDraftModel)
                .string()
                .to_owned(),
            ColumnDef::new(BenchmarkRuns::SpecNMax).integer().to_owned(),
            ColumnDef::new(BenchmarkRuns::SpecNMin).integer().to_owned(),
            ColumnDef::new(BenchmarkRuns::SpecPMin).double().to_owned(),
            ColumnDef::new(BenchmarkRuns::ConfigRecorded)
                .boolean()
                .to_owned(),
        ] {
            manager
                .alter_table(
                    Table::alter()
                        .table(BenchmarkRuns::Table)
                        .add_column(column)
                        .to_owned(),
                )
                .await?;
        }
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        for column in [
            BenchmarkRuns::SpecType,
            BenchmarkRuns::SpecDraftModel,
            BenchmarkRuns::SpecNMax,
            BenchmarkRuns::SpecNMin,
            BenchmarkRuns::SpecPMin,
            BenchmarkRuns::ConfigRecorded,
        ] {
            manager
                .alter_table(
                    Table::alter()
                        .table(BenchmarkRuns::Table)
                        .drop_column(column)
                        .to_owned(),
                )
                .await?;
        }
        Ok(())
    }
}

#[derive(Iden)]
enum BenchmarkRuns {
    Table,
    SpecType,
    SpecDraftModel,
    SpecNMax,
    SpecNMin,
    SpecPMin,
    ConfigRecorded,
}
