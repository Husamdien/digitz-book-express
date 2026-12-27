// Request limits, kept in memory: they start again when the server restarts and
// are not shared between several server processes.
const HOUR = 60 * 60 * 1000;

// Each kind of request has its own count.
const createLimit = () => {
  const readers = new Map(); // email -> times of the last hour
  let day = "";
  let today = 0;

  const turnDay = () => {
    const date = new Date().toISOString().slice(0, 10);
    if (date !== day) {
      day = date;
      today = 0;
    }
  };

  // Counts one request. Returns false when a limit is reached.
  const take = (reader, { perReaderPerHour, perDay }) => {
    const now = Date.now();
    turnDay();

    const recent = (readers.get(reader) || []).filter((time) => now - time < HOUR);
    if (recent.length >= perReaderPerHour || today >= perDay) return false;

    readers.set(reader, [...recent, now]);
    today += 1;

    // Forget readers who have been quiet for an hour.
    if (readers.size > 10000) {
      for (const [key, times] of readers) {
        if (now - times[times.length - 1] >= HOUR) readers.delete(key);
      }
    }
    return true;
  };
  // Is it the limit of the day that is reached? Then an hour of waiting does not help.
  take.isDayFull = ({ perDay }) => {
    turnDay();
    return today >= perDay;
  };
  // What came to nothing does not count.
  take.giveBack = (reader) => {
    const times = readers.get(reader);
    if (!times?.length) return;
    times.pop();
    if (!times.length) readers.delete(reader);
    today = Math.max(0, today - 1);
  };
  return take;
};

exports.createLimit = createLimit;
exports.takeRequest = createLimit();
