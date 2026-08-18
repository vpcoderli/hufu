const STATES = new Set(['observed', 'approved', 'assumed', 'unknown']);
const NAMED_KEY = /^[a-z][a-z0-9_-]*$/;
const BASE_TRIPLE_KEYS = new Set(['source', 'state', 'value']);
const STREAM_KEYS = new Set([
  ...BASE_TRIPLE_KEYS,
  'redacted',
  'redaction_reason',
]);
const COMMAND_KEYS = new Set([
  'build',
  'deploy',
  'install',
  'lint',
  'rollback',
  'start',
  'test',
  'typecheck',
]);
const TESTING_KEYS = new Set(['configurations', 'frameworks']);
const BASELINE_PAYLOAD_KEYS = new Set([
  'command',
  'exit_code',
  'stderr',
  'stdout',
  'working_directory',
]);
const COLLECTION_KEYS = new Set([
  'ci',
  'deployment_topology',
  'entrypoints',
  'evidence',
  'languages',
  'modules',
  'naming_conventions',
  'package_managers',
  'prohibited_changes',
  'protected_scope',
  'public_interfaces',
  'repository_instructions',
  'runtimes',
  'source_layout',
  'test_layout',
]);
const SCALAR_KEYS = new Set([
  'migrations',
  'mode',
  'persistence',
  'root',
  'version_control',
]);
export const CANONICAL_REDACTION_REASONS = Object.freeze([
  'aws-access-key-id',
  'basic-auth',
  'bearer-token',
  'credential-assignment',
  'github-token',
  'jwt',
  'openai-api-key',
  'private-key',
  'slack-token',
  'uri-credentials',
]);
const REDACTION_REASONS = new Set(CANONICAL_REDACTION_REASONS);
const CANONICAL_REDACTION_REASON_SOURCE =
  CANONICAL_REDACTION_REASONS.join('|');

export const PROJECT_PROFILE_TOP_LEVEL_KEYS = Object.freeze([
  'baseline_checks',
  'ci',
  'commands',
  'deployment_topology',
  'entrypoints',
  'evidence',
  'languages',
  'migrations',
  'mode',
  'modules',
  'naming_conventions',
  'package_managers',
  'persistence',
  'prohibited_changes',
  'protected_scope',
  'public_interfaces',
  'repository_instructions',
  'root',
  'runtimes',
  'source_layout',
  'test_layout',
  'testing',
  'version_control',
]);

function isObject(value) {
  return (
    value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
  );
}

function ownKeys(value) {
  return isObject(value) ? Object.keys(value) : [];
}

function closeObject(value, allowed, path, errors, label = 'field') {
  if (!isObject(value)) {
    errors.push(`${path} must be an object`);
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      errors.push(`${path}.${key} is not allowed`);
    }
  }
  for (const key of allowed) {
    if (!Object.hasOwn(value, key)) {
      errors.push(`${path}.${key} is required ${label}`);
    }
  }
  return true;
}

function validateTriple(node, path, errors, {
  allowedKeys = BASE_TRIPLE_KEYS,
  value,
} = {}) {
  if (!closeObject(node, allowedKeys, path, errors, 'triple field')) {
    errors.push(`${path} must be a value/state/source triple`);
    return false;
  }
  if (!STATES.has(node.state)) {
    errors.push(`${path}.state is invalid`);
  }
  if (typeof node.source !== 'string' || node.source.trim().length === 0) {
    errors.push(`${path}.source must be a nonempty string`);
  }
  if (node.state === 'unknown' && node.value !== null) {
    errors.push(`${path}.value must be null when state is unknown`);
  }
  value?.(node.value, `${path}.value`, errors, node.state);
  return true;
}

function validateScalar(value, path, errors) {
  if (value !== null && typeof value !== 'string') {
    errors.push(`${path} must be a string or null`);
  }
}

function validateScalarTriple(node, path, errors) {
  validateTriple(node, path, errors, { value: validateScalar });
}

function validateCollection(node, path, errors) {
  validateTriple(node, path, errors, {
    value(value, valuePath, currentErrors, state) {
      if (state === 'unknown' && value === null) return;
      if (!Array.isArray(value)) {
        currentErrors.push(`${valuePath} must be an array`);
        return;
      }
      value.forEach((item, index) => {
        validateScalarTriple(item, `${valuePath}[${index}]`, currentErrors);
      });
    },
  });
}

function validateNamedTripleMap(value, path, errors, state) {
  if (state === 'unknown' && value === null) return;
  if (!isObject(value)) {
    errors.push(`${path} must be a named triple map`);
    return;
  }
  if (Object.keys(value).length === 0) {
    errors.push(`${path} must contain at least one named triple`);
  }
  for (const [key, item] of Object.entries(value)) {
    if (!NAMED_KEY.test(key)) {
      errors.push(`${path}.${key} has an invalid name`);
    }
    validateScalarTriple(item, `${path}.${key}`, errors);
  }
}

function validateCommands(node, path, errors) {
  validateTriple(node, path, errors, {
    value(value, valuePath, currentErrors, state) {
      if (state === 'unknown' && value === null) return;
      if (!closeObject(
        value,
        COMMAND_KEYS,
        valuePath,
        currentErrors,
        'command',
      )) return;
      for (const key of COMMAND_KEYS) {
        if (!Object.hasOwn(value, key)) continue;
        if (key === 'test') {
          validateTriple(value[key], `${valuePath}.test`, currentErrors, {
            value: validateNamedTripleMap,
          });
        } else {
          validateScalarTriple(
            value[key],
            `${valuePath}.${key}`,
            currentErrors,
          );
        }
      }
    },
  });
}

function validateTesting(node, path, errors) {
  validateTriple(node, path, errors, {
    value(value, valuePath, currentErrors, state) {
      if (state === 'unknown' && value === null) return;
      if (!closeObject(
        value,
        TESTING_KEYS,
        valuePath,
        currentErrors,
        'testing map',
      )) return;
      for (const key of TESTING_KEYS) {
        if (Object.hasOwn(value, key)) {
          validateNamedTripleMap(
            value[key],
            `${valuePath}.${key}`,
            currentErrors,
            'observed',
          );
        }
      }
    },
  });
}

function redact(text) {
  const reasons = [];
  let value = text;
  const replace = (pattern, reason, replacement) => {
    let matched = false;
    value = value.replace(pattern, (...args) => {
      matched = true;
      return typeof replacement === 'function'
        ? replacement(...args)
        : replacement;
    });
    if (matched) reasons.push(reason);
  };

  replace(
    /\b(Bearer)([ \t]+)[A-Za-z0-9._~+/-]+=*/gi,
    'bearer-token',
    (_match, scheme, separator) => (
      `${scheme}${separator}[REDACTED:bearer-token]`
    ),
  );
  replace(
    /\b(Authorization[ \t]*:[ \t]*Basic)([ \t]+)[A-Za-z0-9+/]{4,}={0,2}(?![A-Za-z0-9+/=])/gi,
    'basic-auth',
    (_match, prefix, separator) => (
      `${prefix}${separator}[REDACTED:basic-auth]`
    ),
  );
  replace(
    /\b([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^@\s/]+)@/gi,
    'uri-credentials',
    (_match, scheme) => `${scheme}[REDACTED:uri-credentials]@`,
  );
  replace(
    /\b(api[_-]?key|access[_-]?token|auth[_-]?token|secret|password|passwd)(\s*[:=]\s*)(?!\[REDACTED:)(?:"[^"\n]*"|'[^'\n]*'|[^\s\n]+)/gi,
    'credential-assignment',
    (_match, key, separator) => (
      `${key}${separator}[REDACTED:credential-assignment]`
    ),
  );
  replace(
    /(^|[^A-Za-z0-9_-])sk-proj-[A-Za-z0-9_-]{8,}(?![A-Za-z0-9_-])/g,
    'openai-api-key',
    (_match, boundary) => (
      `${boundary}[REDACTED:openai-api-key]`
    ),
  );
  replace(
    /(^|[^A-Za-z0-9_])ghp_[A-Za-z0-9]{20,}(?![A-Za-z0-9])/g,
    'github-token',
    (_match, boundary) => `${boundary}[REDACTED:github-token]`,
  );
  replace(
    /(^|[^A-Za-z0-9-])xoxb-[A-Za-z0-9-]{16,}(?![A-Za-z0-9-])/g,
    'slack-token',
    (_match, boundary) => `${boundary}[REDACTED:slack-token]`,
  );
  replace(
    /(^|[^A-Z0-9])AKIA[A-Z0-9]{16}(?![A-Z0-9])/g,
    'aws-access-key-id',
    (_match, boundary) => (
      `${boundary}[REDACTED:aws-access-key-id]`
    ),
  );
  replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    'jwt',
    '[REDACTED:jwt]',
  );
  replace(
    /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY)-----[\s\S]*?-----END \1-----/g,
    'private-key',
    '[REDACTED:private-key]',
  );

  return { value, reasons: [...new Set(reasons)].sort() };
}

export function sanitizeStream(text) {
  if (typeof text !== 'string') {
    throw new TypeError('Stream text must be a string');
  }
  const sanitized = redact(text);
  const existingMarkerReasons = [
    ...text.matchAll(
      new RegExp(
        `\\[REDACTED:(${CANONICAL_REDACTION_REASON_SOURCE})\\]`,
        'g',
      ),
    ),
  ].map((match) => match[1]);
  const reasons = [
    ...new Set([...sanitized.reasons, ...existingMarkerReasons]),
  ].sort();
  return {
    value: sanitized.value,
    state: 'observed',
    source: 'executed read-only check',
    redacted: reasons.length > 0,
    redaction_reason: reasons.length > 0
      ? reasons
      : null,
  };
}

function validateStream(node, path, errors) {
  if (!validateTriple(node, path, errors, {
    allowedKeys: STREAM_KEYS,
    value(value, valuePath, currentErrors, state) {
      if (state === 'unknown' && value === null) return;
      if (typeof value !== 'string') {
        currentErrors.push(`${valuePath} must be a string`);
      }
    },
  })) return;
  if (typeof node.redacted !== 'boolean') {
    errors.push(`${path}.redacted must be a boolean`);
  }
  if (node.state === 'unknown' && node.redacted !== false) {
    errors.push(`${path}.redacted must be false when state is unknown`);
  }
  if (node.state === 'unknown' && node.redaction_reason !== null) {
    errors.push(
      `${path}.redaction_reason must be null when state is unknown`,
    );
  }
  if (node.redacted === false && node.redaction_reason !== null) {
    errors.push(`${path}.redaction_reason must be null when not redacted`);
  }
  if (node.redacted === true) {
    if (
      !Array.isArray(node.redaction_reason)
      || node.redaction_reason.length === 0
      || node.redaction_reason.some((reason) => !REDACTION_REASONS.has(reason))
      || new Set(node.redaction_reason).size !== node.redaction_reason.length
    ) {
      errors.push(`${path}.redaction_reason is invalid`);
    }
    if (typeof node.value === 'string' && !node.value.includes('[REDACTED:')) {
      errors.push(`${path}.value must contain a redaction marker`);
    }
  }
  if (typeof node.value === 'string') {
    const detected = redact(node.value);
    if (detected.reasons.length > 0 || detected.value !== node.value) {
      errors.push(`${path} contains a secret and must be redacted`);
    }
  }
}

function validateIntegerTriple(node, path, errors) {
  validateTriple(node, path, errors, {
    value(value, valuePath, currentErrors, state) {
      if (state === 'unknown' && value === null) return;
      if (!Number.isInteger(value)) {
        currentErrors.push(`${valuePath} must be an integer`);
      }
    },
  });
}

function validateBaselinePayload(value, path, errors) {
  if (!closeObject(
    value,
    BASELINE_PAYLOAD_KEYS,
    path,
    errors,
    'baseline field',
  )) return;
  if (Object.hasOwn(value, 'command')) {
    validateScalarTriple(value.command, `${path}.command`, errors);
  }
  if (Object.hasOwn(value, 'working_directory')) {
    validateScalarTriple(
      value.working_directory,
      `${path}.working_directory`,
      errors,
    );
  }
  if (Object.hasOwn(value, 'stdout')) {
    validateStream(value.stdout, `${path}.stdout`, errors);
  }
  if (Object.hasOwn(value, 'stderr')) {
    validateStream(value.stderr, `${path}.stderr`, errors);
  }
  if (Object.hasOwn(value, 'exit_code')) {
    validateIntegerTriple(value.exit_code, `${path}.exit_code`, errors);
  }
}

function validateBaselineChecks(node, path, errors) {
  validateTriple(node, path, errors, {
    value(value, valuePath, currentErrors, state) {
      if (state === 'unknown' && value === null) return;
      if (!isObject(value)) {
        currentErrors.push(`${valuePath} must be a named baseline map`);
        return;
      }
      if (Object.keys(value).length === 0) {
        currentErrors.push(`${valuePath} must contain a baseline check`);
      }
      for (const [key, check] of Object.entries(value)) {
        if (!NAMED_KEY.test(key)) {
          currentErrors.push(`${valuePath}.${key} has an invalid name`);
        }
        validateTriple(check, `${valuePath}.${key}`, currentErrors, {
          value(checkValue, checkPath, checkErrors, checkState) {
            if (checkState === 'unknown' && checkValue === null) return;
            validateBaselinePayload(checkValue, checkPath, checkErrors);
          },
        });
      }
    },
  });
}

export function validateProjectProfile(profile) {
  const errors = [];
  const expected = new Set(PROJECT_PROFILE_TOP_LEVEL_KEYS);
  if (!closeObject(profile, expected, '$', errors, 'profile field')) {
    return errors;
  }
  for (const key of SCALAR_KEYS) {
    if (Object.hasOwn(profile, key)) {
      validateScalarTriple(profile[key], `$.${key}`, errors);
    }
  }
  if (
    isObject(profile.mode)
    && !['existing', 'greenfield'].includes(profile.mode.value)
  ) {
    errors.push('$.mode.value must be existing or greenfield');
  }
  for (const key of COLLECTION_KEYS) {
    if (Object.hasOwn(profile, key)) {
      validateCollection(profile[key], `$.${key}`, errors);
    }
  }
  if (Object.hasOwn(profile, 'commands')) {
    validateCommands(profile.commands, '$.commands', errors);
  }
  if (Object.hasOwn(profile, 'testing')) {
    validateTesting(profile.testing, '$.testing', errors);
  }
  if (Object.hasOwn(profile, 'baseline_checks')) {
    validateBaselineChecks(
      profile.baseline_checks,
      '$.baseline_checks',
      errors,
    );
  }
  return errors;
}

export function parseProjectProfile(source) {
  if (typeof source !== 'string') {
    throw new TypeError('Project Profile source must be a string');
  }
  const matches = [
    ...source.matchAll(
      /(?:^|\n)## Machine Profile\s*\n+```json\s*\n([\s\S]*?)\n```(?:\n|$)/g,
    ),
  ];
  if (matches.length !== 1) {
    throw new Error('Project Profile must contain exactly one Machine Profile JSON block');
  }
  try {
    return JSON.parse(matches[0][1]);
  } catch {
    throw new Error('Machine Profile JSON is invalid');
  }
}

export function assertValidProjectProfileSource(source) {
  const errors = validateProjectProfile(parseProjectProfile(source));
  if (errors.length > 0) {
    throw new Error(`Machine Profile validation failed: ${errors.join('; ')}`);
  }
}
