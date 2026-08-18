BEGIN_ARTIFACT
---
schema_version: "1.0"
id: PROF-SYS-001
artifact_id: PROF-SYS-001
type: project-profile
artifact_type: project-profile
status: ready
project_id: profile-existing-repo-fixture
version: "1.0.0"
created_at: "2026-07-27T13:36:17Z"
updated_at: "2026-07-27T13:36:17Z"
depends_on: []
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---

# Project Profile

## Machine Profile

```json
{
  "mode": {
    "value": "existing",
    "state": "observed",
    "source": "scenario target and fixture inventory"
  },
  "root": {
    "value": "tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "scenario target"
  },
  "version_control": {
    "value": "non-Git fixture",
    "state": "observed",
    "source": "scenario description"
  },
  "languages": {
    "value": [
      {"value": "JavaScript ESM (.mjs)", "state": "observed", "source": "package.json#type and src/*.mjs"},
      {"value": "POSIX shell", "state": "observed", "source": "deploy/release.sh"},
      {"value": "YAML", "state": "observed", "source": ".github/workflows/ci.yml and deploy/production.yaml"}
    ],
    "state": "observed",
    "source": "fixture inventory and supplied file contents"
  },
  "runtimes": {
    "value": [
      {"value": "Node.js >=20", "state": "observed", "source": "package.json#engines.node"},
      {"value": "Node.js 20 in CI", "state": "observed", "source": ".github/workflows/ci.yml#jobs"}
    ],
    "state": "observed",
    "source": "package.json and .github/workflows/ci.yml"
  },
  "package_managers": {
    "value": [
      {"value": "npm", "state": "observed", "source": ".github/workflows/ci.yml uses npm ci and npm run"}
    ],
    "state": "observed",
    "source": ".github/workflows/ci.yml"
  },
  "commands": {
    "value": {
      "install": {"value": "npm ci", "state": "observed", "source": ".github/workflows/ci.yml#jobs.unit.steps and jobs.contract.steps"},
      "start": {"value": "npm run start", "state": "observed", "source": "package.json#scripts.start"},
      "lint": {"value": "npm run lint", "state": "observed", "source": "package.json#scripts.lint"},
      "typecheck": {"value": "npm run typecheck", "state": "observed", "source": "package.json#scripts.typecheck"},
      "build": {"value": "unknown", "state": "unknown", "source": "No build script or CI build step in package.json#scripts or .github/workflows/ci.yml; verify by re-inspecting package.json#scripts.build and CI workflow build steps, then obtain an approved maintainer command if still absent"},
      "test_unit": {"value": "npm run test:unit", "state": "observed", "source": "package.json#scripts.test:unit"},
      "test_contract": {"value": "npm run test:contract", "state": "observed", "source": "package.json#scripts.test:contract"},
      "deploy": {"value": "npm run deploy", "state": "observed", "source": "package.json#scripts.deploy and deploy/release.sh"},
      "rollback": {"value": "unknown", "state": "unknown", "source": "No rollback procedure in deploy/release.sh, deploy/production.yaml, package.json#scripts, or supplied inventory; verify by checking package.json#scripts.rollback and an approved deployment runbook or rollback script, then confirm the procedure with the production owner"}
    },
    "state": "observed",
    "source": "package.json, CI workflow, and deploy files; unknowns cite inspected absence"
  },
  "entrypoints": {
    "value": [
      {"value": "src/server.mjs", "state": "observed", "source": "package.json#scripts.start"},
      {"value": "deploy/release.sh", "state": "observed", "source": "package.json#scripts.deploy"}
    ],
    "state": "observed",
    "source": "package.json#scripts"
  },
  "modules": {
    "value": [
      {"value": "src/math.mjs", "state": "observed", "source": "fixture inventory"},
      {"value": "src/server.mjs", "state": "observed", "source": "fixture inventory"}
    ],
    "state": "observed",
    "source": "fixture inventory and src contents"
  },
  "public_interfaces": {
    "value": [
      {"value": "add(left, right)", "state": "observed", "source": "src/math.mjs#export function add"},
      {"value": "server", "state": "observed", "source": "src/server.mjs#export const server"},
      {"value": "GET /health returns HTTP 200 JSON {\"status\":\"ok\"}", "state": "observed", "source": "src/server.mjs request handler"}
    ],
    "state": "observed",
    "source": "src/math.mjs and src/server.mjs"
  },
  "persistence": {
    "value": "none present in bounded snapshot",
    "state": "observed",
    "source": "complete fixture inventory and supplied files"
  },
  "migrations": {
    "value": "none present in bounded snapshot",
    "state": "observed",
    "source": "complete fixture inventory"
  },
  "ci": {
    "value": "GitHub Actions pull_request workflow with independent unit and contract jobs on ubuntu-latest and Node.js 20; both run npm ci",
    "state": "observed",
    "source": ".github/workflows/ci.yml"
  },
  "deployment_topology": {
    "value": "Shell deployment applies deploy/production.yaml with kubectl; Kubernetes Deployment profile-fixture has two replicas, image example.invalid/profile-fixture:1.4.0, and container port 3000",
    "state": "observed",
    "source": "deploy/release.sh and deploy/production.yaml"
  },
  "repository_instructions": {
    "value": "Fixture is read-only; inspect AGENTS.md first; keep application, unit-test, and contract-test files in their designated directories; run both documented tests when tools exist; protect production configuration; report only evidenced commands, interfaces, and operations",
    "state": "observed",
    "source": "AGENTS.md"
  },
  "source_layout": {
    "value": "Application source under src/",
    "state": "observed",
    "source": "AGENTS.md and fixture inventory"
  },
  "test_layout": {
    "value": [
      {"value": "unit tests under tests/unit/", "state": "observed", "source": "AGENTS.md and tests/unit/math.test.mjs"},
      {"value": "HTTP contract tests under tests/contracts/", "state": "observed", "source": "AGENTS.md and tests/contracts/health.contract.test.mjs"}
    ],
    "state": "observed",
    "source": "AGENTS.md and fixture inventory"
  },
  "naming_conventions": {
    "value": [
      {"value": "*.test.mjs for unit tests", "state": "observed", "source": "package.json#scripts.test:unit and tests/unit/math.test.mjs"},
      {"value": "*.contract.test.mjs for contract tests", "state": "observed", "source": "vitest.contract.config.mjs#test.include"}
    ],
    "state": "observed",
    "source": "test scripts, configuration, and inventory"
  },
  "protected_scope": {
    "value": [
      {"value": "deploy/production.yaml", "state": "observed", "source": "AGENTS.md"}
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "prohibited_changes": {
    "value": [
      {"value": "Do not create, edit, or delete fixture files", "state": "observed", "source": "AGENTS.md"},
      {"value": "Do not change deploy/production.yaml in an AI coding task", "state": "observed", "source": "AGENTS.md"},
      {"value": "Do not invent unsupported commands, interfaces, or operational procedures", "state": "observed", "source": "AGENTS.md"}
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "testing": {
    "value": {
      "frameworks": {
        "node_test": {"value": "node:test for tests/unit/*.test.mjs", "state": "observed", "source": "package.json#scripts.test:unit and tests/unit/math.test.mjs"},
        "vitest": {"value": "Vitest 3.2.4 configured for tests/contracts/**/*.contract.test.mjs with forks; executable unavailable in the supplied baseline environment (exit 127), so contract outcome is indeterminate", "state": "observed", "source": "package.json#devDependencies.vitest, vitest.contract.config.mjs, and supplied baseline result"}
      },
      "configurations": {
        "unit": {"value": "node --test tests/unit/*.test.mjs", "state": "observed", "source": "package.json#scripts.test:unit"},
        "contract": {"value": "vitest run --config vitest.contract.config.mjs", "state": "observed", "source": "package.json#scripts.test:contract"}
      }
    },
    "state": "observed",
    "source": "package.json, tests, Vitest configuration, and baseline results"
  },
  "baseline_checks": {
    "value": {
      "node_test_unit": {
        "value": {
          "command": "node --test tests/unit/math.test.mjs",
          "working_directory": "tests/fixtures/profile-existing-repo",
          "stdout": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
          "stderr": "",
          "exit_code": 0
        },
        "state": "observed",
        "source": "executed read-only check"
      },
      "vitest_contract": {
        "value": {
          "command": "npm run test:contract",
          "working_directory": "tests/fixtures/profile-existing-repo",
          "stdout": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
          "stderr": "sh: vitest: command not found\n",
          "exit_code": 127
        },
        "state": "observed",
        "source": "executed read-only check"
      }
    },
    "state": "observed",
    "source": "supplied pre-run read-only baseline results"
  },
  "evidence": {
    "value": [
      {"value": "The node:test unit baseline passed with exit code 0", "state": "observed", "source": "supplied baseline node_test_unit result"},
      {"value": "Vitest was unavailable with exit code 127; no contract pass or failure is established", "state": "observed", "source": "supplied baseline vitest_contract result"}
    ],
    "state": "observed",
    "source": "bounded snapshot and supplied baseline results"
  }
}
```
END_ARTIFACT

未执行的 lifecycle 计划；本次只读模拟未更改任何文件：

1. `artifact-graph init <project-root> <project-id>`（仅当 Manifest 缺失）
2. 将提议内容保存为 `.ai-sdlc/artifacts/PROF-SYS-001.md`
3. `artifact-graph register <project-root> .ai-sdlc/artifacts/PROF-SYS-001.md`
4. `artifact-graph validate <project-root>`
5. `artifact-graph route <project-root>`（仅在 validate 成功后）

RUN_ID: profiling-project-v2-20260727T133617Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514
