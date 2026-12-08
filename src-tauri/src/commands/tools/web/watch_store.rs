//! The stored page versions of a scheduled `web_fetch` watch (table `web_watches`). `record` keeps the lines a
//! read found and moves the versions on when the run changes, then compares the read with the baseline
//! (see `watch`). `delete_scope` drops a schedule's versions when the schedule is deleted. Errors come back as
//! text; the caller leaves the block out and keeps the fetch.
use super::watch::{self, Comparison};
use crate::commands::tools::limits::{WATCH_MAX_URLS, WATCH_TEXT_MAX_CHARS};
use crate::entities::web_watch::{ActiveModel, Column, Entity, Model};
use sea_orm::sea_query::OnConflict;
use sea_orm::{
    ColumnTrait, ConnectionTrait, DatabaseConnection, DbErr, EntityTrait, QueryFilter, QueryOrder,
    Set, TransactionTrait,
};

/// Stores `lines`, the lines one read of `url` found in run `run` of schedule `scope`, read at `now` (Unix
/// epoch milliseconds), and says what changed since the previous run. A read in a new run moves the stored
/// read to the baseline. A read in the same run replaces only the stored read, so it still compares with the
/// baseline of the run before.
pub(super) async fn record(
    db: &DatabaseConnection,
    scope: &str,
    run: &str,
    url: &str,
    lines: Vec<String>,
    now: i64,
) -> Result<Comparison, String> {
    let lines = watch::cap_lines(lines, WATCH_TEXT_MAX_CHARS);
    let txn = db.begin().await.map_err(storage_error)?;
    let stored = Entity::find_by_id((scope.to_owned(), url.to_owned()))
        .one(&txn)
        .await
        .map_err(storage_error)?;
    let baseline = baseline_for(stored.as_ref(), run);
    let (baseline_text, baseline_at) = match &baseline {
        Some((text, at)) => (Some(text.clone()), Some(*at)),
        None => (None, None),
    };
    let row = ActiveModel {
        scope: Set(scope.to_owned()),
        url: Set(url.to_owned()),
        baseline_text: Set(baseline_text),
        baseline_at: Set(baseline_at),
        current_text: Set(watch::stored_text(&lines)),
        current_run: Set(run.to_owned()),
        current_at: Set(now),
    };
    Entity::insert(row)
        .on_conflict(
            OnConflict::columns([Column::Scope, Column::Url])
                .update_columns([
                    Column::BaselineText,
                    Column::BaselineAt,
                    Column::CurrentText,
                    Column::CurrentRun,
                    Column::CurrentAt,
                ])
                .to_owned(),
        )
        .exec_without_returning(&txn)
        .await
        .map_err(storage_error)?;
    drop_oldest_addresses(&txn, scope)
        .await
        .map_err(storage_error)?;
    txn.commit().await.map_err(storage_error)?;
    let previous = baseline.map(|(text, at)| (watch::stored_lines(&text), at));
    Ok(watch::compare(previous, &lines))
}

/// The baseline of a read in run `run`: the stored read when it is from an earlier run, or the baseline kept
/// beside it when it is from `run` itself. `None` when no earlier read exists.
fn baseline_for(stored: Option<&Model>, run: &str) -> Option<(String, i64)> {
    let row = stored?;
    if row.current_run != run {
        return Some((row.current_text.clone(), row.current_at));
    }
    row.baseline_text.clone().zip(row.baseline_at)
}

/// Drops the addresses of `scope` past `WATCH_MAX_URLS`, the ones read longest ago first.
async fn drop_oldest_addresses<C: ConnectionTrait>(db: &C, scope: &str) -> Result<(), DbErr> {
    let stale: Vec<String> = Entity::find()
        .filter(Column::Scope.eq(scope))
        .order_by_desc(Column::CurrentAt)
        .all(db)
        .await?
        .into_iter()
        .skip(WATCH_MAX_URLS)
        .map(|row| row.url)
        .collect();
    if stale.is_empty() {
        return Ok(());
    }
    Entity::delete_many()
        .filter(Column::Scope.eq(scope))
        .filter(Column::Url.is_in(stale))
        .exec(db)
        .await
        .map(|_| ())
}

/// Drops every stored read of schedule `scope`. Nothing stored is a no-op.
pub(crate) async fn delete_scope<C: ConnectionTrait>(db: &C, scope: &str) -> Result<(), String> {
    Entity::delete_many()
        .filter(Column::Scope.eq(scope))
        .exec(db)
        .await
        .map(|_| ())
        .map_err(storage_error)
}

fn storage_error(error: DbErr) -> String {
    format!("The page versions could not be stored: {error}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;
    use crate::commands::dispatch_schedules::delete_schedule;

    const URL: &str = "https://example.com/price";

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    fn lines(items: &[&str]) -> Vec<String> {
        items.iter().map(|item| (*item).to_owned()).collect()
    }

    async fn read(
        db: &DatabaseConnection,
        scope: &str,
        run: &str,
        at: i64,
        items: &[&str],
    ) -> Comparison {
        record(db, scope, run, URL, lines(items), at)
            .await
            .expect("record")
    }

    async fn stored(db: &DatabaseConnection, scope: &str, url: &str) -> Option<Model> {
        Entity::find_by_id((scope.to_owned(), url.to_owned()))
            .one(db)
            .await
            .expect("query")
    }

    async fn count(db: &DatabaseConnection, scope: &str) -> usize {
        Entity::find()
            .filter(Column::Scope.eq(scope))
            .all(db)
            .await
            .expect("query")
            .len()
    }

    #[tokio::test]
    async fn the_first_read_is_a_first_check_and_stores_no_baseline() {
        let (_tmp, db) = open("watch-first").await;
        assert_eq!(
            read(&db, "s1", "run-1", 100, &["Price 10"]).await,
            Comparison::First
        );
        let row = stored(&db, "s1", URL).await.expect("row");
        assert_eq!(row.baseline_text, None);
        assert_eq!(row.baseline_at, None);
        assert_eq!(row.current_text, "Price 10");
        assert_eq!(row.current_run, "run-1");
        assert_eq!(row.current_at, 100);
    }

    #[tokio::test]
    async fn a_second_read_in_the_first_run_is_still_a_first_check() {
        let (_tmp, db) = open("watch-first-run").await;
        read(&db, "s1", "run-1", 100, &["A"]).await;
        assert_eq!(
            read(&db, "s1", "run-1", 150, &["B"]).await,
            Comparison::First
        );
    }

    #[tokio::test]
    async fn the_same_lines_in_the_next_run_are_no_change() {
        let (_tmp, db) = open("watch-same").await;
        read(&db, "s1", "run-1", 100, &["Price 10", "Keep"]).await;
        assert_eq!(
            read(&db, "s1", "run-2", 200, &["Price 10", "Keep"]).await,
            Comparison::Same { since: 100 }
        );
    }

    #[tokio::test]
    async fn added_and_removed_lines_come_back_as_a_change() {
        let (_tmp, db) = open("watch-changed").await;
        read(&db, "s1", "run-1", 100, &["Price 10", "Keep"]).await;
        assert_eq!(
            read(&db, "s1", "run-2", 200, &["Price 12", "Keep", "New"]).await,
            Comparison::Changed {
                since: 100,
                added: lines(&["Price 12", "New"]),
                removed: lines(&["Price 10"]),
            }
        );
    }

    #[tokio::test]
    async fn a_second_read_in_the_same_run_keeps_the_baseline_of_the_previous_run() {
        let (_tmp, db) = open("watch-same-run").await;
        read(&db, "s1", "run-1", 100, &["A"]).await;
        read(&db, "s1", "run-2", 200, &["B"]).await;
        assert_eq!(
            read(&db, "s1", "run-2", 300, &["C"]).await,
            Comparison::Changed {
                since: 100,
                added: lines(&["C"]),
                removed: lines(&["A"]),
            }
        );
        let row = stored(&db, "s1", URL).await.expect("row");
        assert_eq!(row.baseline_text.as_deref(), Some("A"));
        assert_eq!(row.baseline_at, Some(100));
        assert_eq!(row.current_text, "C");
        assert_eq!(row.current_at, 300);
    }

    #[tokio::test]
    async fn the_next_run_moves_the_baseline_on() {
        let (_tmp, db) = open("watch-next-run").await;
        read(&db, "s1", "run-1", 100, &["A"]).await;
        read(&db, "s1", "run-2", 200, &["B"]).await;
        read(&db, "s1", "run-2", 300, &["C"]).await;
        assert_eq!(
            read(&db, "s1", "run-3", 400, &["C"]).await,
            Comparison::Same { since: 300 }
        );
        let row = stored(&db, "s1", URL).await.expect("row");
        assert_eq!(row.baseline_text.as_deref(), Some("C"));
        assert_eq!(row.baseline_at, Some(300));
    }

    #[tokio::test]
    async fn schedules_do_not_share_their_versions() {
        let (_tmp, db) = open("watch-scopes").await;
        read(&db, "s1", "run-1", 100, &["A"]).await;
        assert_eq!(
            read(&db, "s2", "run-1", 150, &["A"]).await,
            Comparison::First
        );
        assert_eq!(count(&db, "s1").await, 1);
        assert_eq!(count(&db, "s2").await, 1);
    }

    #[tokio::test]
    async fn an_address_past_the_cap_drops_the_one_read_longest_ago() {
        let (_tmp, db) = open("watch-cap-urls").await;
        for index in 0..=WATCH_MAX_URLS {
            let url = format!("https://example.com/{index}");
            let at = i64::try_from(index).expect("small index");
            record(&db, "s1", "run-1", &url, lines(&["x"]), 100 + at)
                .await
                .expect("record");
        }
        assert_eq!(count(&db, "s1").await, WATCH_MAX_URLS);
        assert!(stored(&db, "s1", "https://example.com/0").await.is_none());
        assert!(
            stored(&db, "s1", &format!("https://example.com/{WATCH_MAX_URLS}"))
                .await
                .is_some()
        );
    }

    #[tokio::test]
    async fn the_stored_text_is_capped() {
        let (_tmp, db) = open("watch-cap-text").await;
        let long = vec!["a".repeat(60_000), "b".repeat(60_000)];
        record(&db, "s1", "run-1", URL, long, 100)
            .await
            .expect("record");
        let row = stored(&db, "s1", URL).await.expect("row");
        assert!(row.current_text.chars().count() <= WATCH_TEXT_MAX_CHARS);
        assert!(row.current_text.starts_with("aaa"));
        assert!(!row.current_text.contains('b'));
    }

    #[tokio::test]
    async fn deleting_a_schedule_drops_its_versions_and_no_others() {
        let (_tmp, db) = open("watch-delete").await;
        read(&db, "s1", "run-1", 100, &["A"]).await;
        read(&db, "s2", "run-1", 100, &["A"]).await;
        delete_schedule(&db, "s1").await.expect("delete");
        assert_eq!(count(&db, "s1").await, 0);
        assert_eq!(count(&db, "s2").await, 1);
        delete_scope(&db, "s2").await.expect("delete scope");
        assert_eq!(count(&db, "s2").await, 0);
    }
}
