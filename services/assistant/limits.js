// Request limits, kept in memory: they start again when the server restarts and
// are not shared between several server processes.
const HOUR = 60 * 60 * 1000;

const readers = new Map(); // address -> times of the last hour
let day = "";
let today = 0;

// Counts one request. Returns false when a limit is reached.
exports.takeRequest = (reader, { perReaderPerHour, perDay }) => {
  const now = Date.now();
  const date = new Date(now).toISOString().slice(0, 10);
  if (date !== day) {
    day = date;
    today = 0;
  }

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
