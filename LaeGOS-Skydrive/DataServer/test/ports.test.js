// Ports suite: proves the Go / C# / Prolog / BASIC translations of DataCore
// still agree with the canonical vectors.
//
// The vectors in DataCore/ports/vectors are generated from the canonical Python
// decoder (Examples/decoder.py) by generate_vectors.py, so they are independent
// evidence — not output copied from any port.
//
// A port whose compiler is not installed is reported as skipped rather than
// failed: this suite must stay runnable on a machine that only has Node. The Go
// port is additionally compared against the canonical numbers.json by its own
// Go test, which is the strongest available check.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const portsDir = join(here, '..', '..', 'DataCore', 'ports');
const vectorsDir = join(portsDir, 'vectors');

/** True when the tool runs and reports success for a harmless probe. */
function toolAvailable(command, probeArgs) {
  const result = spawnSync(command, probeArgs, { encoding: 'utf8' });
  return !result.error && result.status === 0;
}

/** Read a vector file and return its data rows as arrays of cells. */
function readVectors(name) {
  const path = join(vectorsDir, name);
  assert.ok(existsSync(path), `${name} is missing from DataCore/ports/vectors`);
  const lines = readFileSync(path, 'utf8').split('\n').filter((line) => line.trim() !== '');
  const header = lines.find((line) => line.startsWith('#'));
  assert.ok(header, `${name} has no header line`);
  const columns = header.replace(/^#/, '').split('\t');
  const rows = lines
    .filter((line) => !line.startsWith('#'))
    .map((line) => line.split('\t'));
  return { columns, rows };
}

test('shared port vectors exist and cover every digit length up to three', () => {
  const digits = readVectors('digits.tsv');
  assert.equal(digits.columns.length, 7, 'digits.tsv should have 7 columns');
  assert.equal(digits.rows.length, 90, 'digits.tsv should cover 4 + 16 + 64 digit strings');
  for (const row of digits.rows) {
    assert.equal(row.length, 7, `malformed digits row: ${row.join('|')}`);
  }

  const chapters = readVectors('chapters.tsv');
  assert.equal(chapters.columns.length, 12, 'chapters.tsv should have 12 columns');
  // radius 1 has 4**1 + 4 = 8 rows, radius 2 has 4**2 + 4 = 20 rows
  assert.equal(chapters.rows.length, 28, 'chapters.tsv should cover R=1 and R=2 completely');
  for (const row of chapters.rows) {
    assert.equal(row.length, 12, `malformed chapter row: ${row.join('|')}`);
  }
});

test('every port declares which compiler it needs', () => {
  const ports = ['go', 'csharp', 'prolog', 'basic'];
  for (const port of ports) {
    const readme = join(portsDir, port, 'README.md');
    assert.ok(existsSync(readme), `${port}/README.md is missing`);
    const text = readFileSync(readme, 'utf8');
    assert.match(text, /Compiler|Runtime/i, `${port}/README.md must name its compiler or runtime`);
  }
});

test('Go port matches the shared vectors and the canonical database', { skip: !toolAvailable('go', ['version']) ? 'Go toolchain not installed' : false }, () => {
  const result = spawnSync('go', ['test', './...'], {
    cwd: join(portsDir, 'go'),
    encoding: 'utf8',
    // Some sandboxes have a read-only home directory; keep the build cache local.
    env: { ...process.env, GOCACHE: '/tmp/gocache-ports', GOPATH: '/tmp/gopath-ports', HOME: process.env.HOME || '/tmp' },
  });
  const output = `${result.stdout || ''}${result.stderr || ''}`;
  assert.equal(result.status, 0, `go test failed:\n${output}`);
  assert.match(output, /ok\s+laegna/, 'go test should report the laegna package as ok');
});

test('C# port runs its own vector comparison', { skip: !toolAvailable('dotnet', ['--version']) ? '.NET SDK not installed' : false }, () => {
  const result = spawnSync('dotnet', ['run', '--verbosity', 'quiet'], {
    cwd: join(portsDir, 'csharp'),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `dotnet run failed:\n${result.stdout || ''}${result.stderr || ''}`);
});

test('Prolog port passes its plunit vectors', { skip: !toolAvailable('swipl', ['--version']) ? 'SWI-Prolog not installed' : false }, () => {
  const result = spawnSync('swipl', ['-g', 'run_tests', '-t', 'halt', 'test_laegna.pl'], {
    cwd: join(portsDir, 'prolog'),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `swipl failed:\n${result.stdout || ''}${result.stderr || ''}`);
});

test('BASIC port passes its vector self-test', { skip: !toolAvailable('fbc', ['-version']) ? 'FreeBASIC not installed' : false }, () => {
  const build = spawnSync('fbc', ['laegna.bas', '-x', 'laegna'], {
    cwd: join(portsDir, 'basic'),
    encoding: 'utf8',
  });
  assert.equal(build.status, 0, `fbc failed:\n${build.stdout || ''}${build.stderr || ''}`);
  const run = spawnSync(join(portsDir, 'basic', 'laegna'), [], { encoding: 'utf8' });
  assert.equal(run.status, 0, `laegna failed:\n${run.stdout || ''}${run.stderr || ''}`);
});
