#!/usr/bin/env node

import {
  initProject,
  loadManifest,
  registerArtifact,
  saveManifest,
  validateArtifactFiles,
} from '../lib/manifest.mjs';
import {
  coverage,
  invalidateArtifact,
  readyTasks,
  validateManifest,
} from '../lib/graph.mjs';
import { routeProject } from '../lib/router.mjs';
import {
  createStableAuthoringContext,
} from '../lib/catalog-context.mjs';
import {
  approveRegisteredArtifact,
} from '../lib/approval-transaction.mjs';
import { materializePlan } from '../lib/plan-materialization.mjs';
import { transitionTask } from '../lib/task-transaction.mjs';
import { finalizeDelivery } from '../lib/delivery-transaction.mjs';

const COMMANDS = new Set([
  'init',
  'register',
  'validate',
  'approve',
  'invalidate',
  'ready',
  'coverage',
  'route',
  'context',
  'materialize-plan',
  'finalize-delivery',
  'task',
]);

function usage() {
  console.error([
    'Usage:',
    '  artifact-graph init <root> <project-id>',
    '  artifact-graph register <root> <artifact-file>',
    '  artifact-graph validate <root>',
    '  artifact-graph approve <root> <artifact-id> <approved-by> <reason>',
    '  artifact-graph invalidate <root> <artifact-id> <reason>',
    '  artifact-graph ready <root>',
    '  artifact-graph coverage <root>',
    '  artifact-graph route <root>',
    '  artifact-graph context <root> <expected-skill>',
    '  artifact-graph materialize-plan <root> <plan-id>',
    '  artifact-graph finalize-delivery <root> <evidence-id>',
    '  artifact-graph task <start|implement|rework|complete|block> <root> <task-id> [reason]',
  ].join('\n'));
}

async function main([command, ...args]) {
  if (command === 'init' && args.length === 2) {
    console.log(JSON.stringify(await initProject(args[0], args[1]), null, 2));
    return;
  }

  if (command === 'register' && args.length === 2) {
    console.log(
      JSON.stringify(await registerArtifact(args[0], args[1]), null, 2),
    );
    return;
  }

  if (
    ['validate', 'ready', 'coverage'].includes(command)
    && args.length === 1
  ) {
    const manifest = await loadManifest(args[0]);
    if (command === 'validate') {
      const errors = [
        ...validateManifest(manifest),
        ...await validateArtifactFiles(args[0], manifest),
      ];
      if (errors.length > 0) {
        console.error(errors.join('\n'));
        process.exitCode = 1;
      } else {
        console.log('PASS: manifest is valid');
      }
      return;
    }

    const result = command === 'ready'
      ? readyTasks(manifest)
      : coverage(manifest);
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (command === 'route' && args.length === 1) {
    const route = await routeProject(args[0]);
    console.log(JSON.stringify(route, null, 2));
    if (route.blocked) {
      process.exitCode = 1;
    }
    return;
  }

  if (command === 'context' && args.length === 2) {
    const context = await createStableAuthoringContext({
      root: args[0],
      expectedSkill: args[1],
    });
    console.log(JSON.stringify(context, null, 2));
    return;
  }

  if (command === 'materialize-plan' && args.length === 2) {
    console.log(JSON.stringify(await materializePlan(args[0], args[1]), null, 2));
    return;
  }

  if (command === 'finalize-delivery' && args.length === 2) {
    console.log(JSON.stringify(await finalizeDelivery(args[0], args[1]), null, 2));
    return;
  }

  if (command === 'task' && args.length >= 3) {
    console.log(JSON.stringify(await transitionTask(
      args[1],
      args[2],
      args[0],
      args.length > 3 ? args.slice(3).join(' ') : undefined,
    ), null, 2));
    return;
  }

  if (command === 'approve' && args.length >= 4) {
    try {
      await approveRegisteredArtifact(
        args[0],
        args[1],
        args[2],
        args.slice(3).join(' '),
      );
    } catch (error) {
      console.error(
        error instanceof Error ? error.message : 'Approval failed',
      );
      process.exitCode = 1;
      return;
    }
    console.log(`Approved ${args[1]}`);
    return;
  }

  if (command === 'invalidate' && args.length >= 3) {
    const manifest = await loadManifest(args[0]);
    const affected = invalidateArtifact(
      manifest,
      args[1],
      args.slice(2).join(' '),
    );
    await saveManifest(args[0], manifest);
    console.log(JSON.stringify(affected));
    return;
  }

  usage();
  process.exitCode = 2;
}

const arguments_ = process.argv.slice(2);
const [invokedCommand] = arguments_;

main(arguments_).catch((error) => {
  const command = COMMANDS.has(invokedCommand) ? invokedCommand : 'command';
  if (command === 'route') {
    console.log(JSON.stringify({
      ok: false,
      blocked: true,
      action: 'blocked',
      next_skill: null,
      reason_code: 'ROUTE_FAILED',
      workflow_state: null,
      selected_artifact_ids: [],
      diagnostics: [{
        code: 'ROUTE_FAILED',
        blocking: true,
        message: 'Route command failed',
      }],
    }, null, 2));
    process.exitCode = 1;
    return;
  }
  if (
    error instanceof Error
    && error.message
      === 'Machine Requirements JSON contains a duplicate object key'
  ) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.error(`ERROR: ${command} failed`);
  process.exitCode = 1;
});
