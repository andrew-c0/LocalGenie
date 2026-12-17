//! The one-job slot the Playground's background jobs share. At most one job runs at a time. The slot
//! holds the running job's state from the moment its process or request starts until `forget`
//! clears it, so a second request is refused and a cancel can find the job by its id.

use std::sync::{Mutex, MutexGuard};

/// A job the slot can find by its id.
pub(super) trait SlotJob {
    fn job_id(&self) -> &str;
}

/// The slot. `busy_message` is the error for a second job; `unavailable_message` is the error when
/// the lock is poisoned.
pub(super) struct JobSlot<T> {
    active: Mutex<Option<T>>,
    busy_message: &'static str,
    unavailable_message: &'static str,
}

impl<T> JobSlot<T> {
    pub(super) const fn new(busy_message: &'static str, unavailable_message: &'static str) -> Self {
        Self {
            active: Mutex::new(None),
            busy_message,
            unavailable_message,
        }
    }

    fn lock(&self) -> Result<MutexGuard<'_, Option<T>>, String> {
        self.active
            .lock()
            .map_err(|_| self.unavailable_message.to_string())
    }

    /// Fill the slot with the job `start` builds. Fails when the slot is taken, or when `start`
    /// fails, which leaves the slot empty. `start` runs under the lock, so two requests cannot both
    /// get in. It returns the job to hold and whatever the caller needs to run it; the caller runs
    /// the job after the lock is released.
    pub(super) fn claim<R>(
        &self,
        start: impl FnOnce() -> Result<(T, R), String>,
    ) -> Result<R, String> {
        let mut active = self.lock()?;
        if active.is_some() {
            return Err(self.busy_message.to_string());
        }
        let (job, rest) = start()?;
        *active = Some(job);
        Ok(rest)
    }

    /// True while a job holds the slot.
    pub(super) fn is_running(&self) -> Result<bool, String> {
        Ok(self.lock()?.is_some())
    }

    /// Take the job out of the slot, whatever it is. Used by the window-destroy handler.
    pub(super) fn take(&self) -> Option<T> {
        self.lock().ok().and_then(|mut active| active.take())
    }
}

impl<T: SlotJob> JobSlot<T> {
    /// Run `f` on the job when it is `job_id`. None when another job, or no job, holds the slot.
    pub(super) fn with_job<R>(
        &self,
        job_id: &str,
        f: impl FnOnce(&mut T) -> R,
    ) -> Result<Option<R>, String> {
        let mut active = self.lock()?;
        Ok(active.as_mut().filter(|job| job.job_id() == job_id).map(f))
    }

    /// Free the slot once `job_id` has finished. Any other job is left alone.
    pub(super) fn forget(&self, job_id: &str) {
        if let Ok(mut active) = self.lock() {
            if active.as_ref().is_some_and(|job| job.job_id() == job_id) {
                *active = None;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Job(&'static str);

    impl SlotJob for Job {
        fn job_id(&self) -> &str {
            self.0
        }
    }

    fn slot() -> JobSlot<Job> {
        JobSlot::new("busy", "unavailable")
    }

    #[test]
    fn a_second_claim_is_refused_until_the_job_is_forgotten() {
        let slot = slot();
        assert_eq!(slot.claim(|| Ok((Job("a"), 1))), Ok(1));
        assert_eq!(slot.is_running(), Ok(true));
        assert_eq!(slot.claim(|| Ok((Job("b"), 2))), Err("busy".to_string()));

        slot.forget("b");
        assert_eq!(slot.is_running(), Ok(true), "another id leaves it alone");
        slot.forget("a");
        assert_eq!(slot.is_running(), Ok(false));
    }

    #[test]
    fn a_failed_start_leaves_the_slot_empty() {
        let slot = slot();
        let error = slot.claim::<()>(|| Err("no program".to_string()));
        assert_eq!(error, Err("no program".to_string()));
        assert_eq!(slot.is_running(), Ok(false));
    }

    #[test]
    fn with_job_reaches_only_the_running_job_and_take_empties_the_slot() {
        let slot = slot();
        assert_eq!(slot.with_job("a", |job| job.0.len()), Ok(None));
        slot.claim(|| Ok((Job("a"), ()))).expect("claim");

        assert_eq!(slot.with_job("b", |job| job.0.len()), Ok(None));
        assert_eq!(slot.with_job("a", |job| job.0.len()), Ok(Some(1)));

        assert_eq!(slot.take().map(|job| job.0), Some("a"));
        assert_eq!(slot.is_running(), Ok(false));
    }
}
