export const LIFECYCLE_EVENT_TYPES = Object.freeze([
  'test:enqueue',
  'test:dequeue',
  'test:start',
  'test:plan',
  'test:complete',
  'test:summary',
]);

export const RUNNER_SUFFIX_LABELS = Object.freeze([
  'tests',
  'suites',
  'pass',
  'fail',
  'cancelled',
  'skipped',
  'todo',
  'duration_ms',
]);

export const CANCELLED_FAILURE_TYPES = Object.freeze([
  'cancelledByParent',
  'testTimeoutFailure',
]);

const LIFECYCLE = new Set(LIFECYCLE_EVENT_TYPES);
const CANCELLED = new Set(CANCELLED_FAILURE_TYPES);

function failureType(event) {
  return event.data?.details?.error?.failureType ?? null;
}

function skipped(event) {
  return (
    event.data !== null
    && typeof event.data === 'object'
    && Object.hasOwn(event.data, 'skip')
  )
    || event.data?.details?.type === 'skip';
}

function todo(event) {
  return (
    event.data !== null
    && typeof event.data === 'object'
    && Object.hasOwn(event.data, 'todo')
  )
    || event.data?.details?.type === 'todo';
}

function outcomeKind(event) {
  if (skipped(event)) return 'skipped';
  if (todo(event)) return 'todo';
  if (event.type === 'test:pass') {
    return 'pass';
  }
  if (event.type === 'test:fail') {
    return CANCELLED.has(failureType(event)) ? 'cancelled' : 'fail';
  }
  return null;
}

function terminalRunnerSuffix(presentation) {
  if (presentation.length < RUNNER_SUFFIX_LABELS.length) return null;
  const suffix = presentation.slice(-RUNNER_SUFFIX_LABELS.length);
  if (!suffix.every(({ type }) => type === 'test:diagnostic')) return null;

  const values = Object.create(null);
  for (let index = 0; index < RUNNER_SUFFIX_LABELS.length; index += 1) {
    const label = RUNNER_SUFFIX_LABELS[index];
    const message = String(suffix[index].data?.message);
    const pattern = label === 'duration_ms'
      ? /^duration_ms ([0-9]+(?:\.[0-9]+)?)$/
      : new RegExp(`^${label} ([0-9]+)$`);
    const match = pattern.exec(message);
    if (match === null) return null;
    values[label] = Number(match[1]);
  }

  const outcomes = presentation.slice(0, -RUNNER_SUFFIX_LABELS.length)
    .filter(({ type }) => type === 'test:pass' || type === 'test:fail');
  const kinds = outcomes.map(outcomeKind);
  const observed = {
    tests: outcomes.length,
    suites: 0,
    pass: kinds.filter((kind) => kind === 'pass').length,
    fail: kinds.filter((kind) => kind === 'fail').length,
    cancelled: kinds.filter((kind) => kind === 'cancelled').length,
    skipped: kinds.filter((kind) => kind === 'skipped').length,
    todo: kinds.filter((kind) => kind === 'todo').length,
  };
  if (!Object.keys(observed).every((key) => values[key] === observed[key])) {
    return null;
  }
  return suffix;
}

function semanticRecord(event) {
  if (event.type === 'test:pass' || event.type === 'test:fail') {
    const failed = event.type === 'test:fail';
    const failure = event.data?.details?.error;
    const cause = failure?.cause;
    return {
      type: event.type,
      name: event.data?.name,
      skip: skipped(event),
      todo: todo(event),
      failure_type: failed ? failure?.failureType ?? null : null,
      error_code: failed ? cause?.code ?? failure?.code ?? null : null,
      error_name: failed ? cause?.name ?? failure?.name ?? null : null,
    };
  }
  if (
    event.type === 'test:stdout'
    || event.type === 'test:stderr'
    || event.type === 'test:diagnostic'
  ) {
    return {
      type: event.type,
      message: String(event.data?.message),
    };
  }
  return {
    type: 'test:unsupported',
    event_type: String(event.type),
  };
}

export default async function* semanticReporter(events) {
  const raw = [];
  for await (const event of events) raw.push(event);
  const presentation = raw.filter(({ type }) => !LIFECYCLE.has(type));
  const runnerSuffix = terminalRunnerSuffix(presentation);
  const visible = runnerSuffix === null
    ? presentation
    : presentation.slice(0, -runnerSuffix.length);
  for (const event of visible) {
    yield `${JSON.stringify(semanticRecord(event))}\n`;
  }
}
