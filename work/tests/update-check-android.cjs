'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const javac = (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'javac') : 'javac');
const java = (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java');
const run = (command,args) => spawnSync(command,args,{encoding:'utf8',cwd:root,timeout:30000});
const classes = fs.mkdtempSync(path.join(os.tmpdir(),'tb-release-metadata-'));
try {
  const args = ['-source','8','-target','8','-d',classes,
    'outputs/ThingsBook/android/java/com/thingsbook/library/ReleaseMetadata.java',
    'work/tests/fixtures/ReleaseMetadataTest.java'];
  let compile = run(javac,args);
  if (compile.error?.code === 'ENOENT') compile = run(java,['-m','jdk.compiler/com.sun.tools.javac.Main',...args]);
  if (compile.error?.code === 'ENOENT' || /Module jdk.compiler not found/.test(compile.stderr || '')) {
    // In CI the Android assertions must run: a skip there is a pass with
    // no assertion, so fail loudly instead (tests.yml installs a JDK).
    assert.ok(!process.env.GITHUB_ACTIONS, 'JDK missing in CI: Android parser assertions did not run');
    console.log('SKIP: JDK is not installed.');
  }
  else {
    assert.equal(compile.status,0,compile.stderr || compile.error?.message);
    const test = run(java,['-cp',classes,'com.thingsbook.library.ReleaseMetadataTest']);
    assert.equal(test.status,0,test.stderr || test.error?.message);
    assert.match(test.stdout, /What's-new parity OK/, 'Android fixture assertions actually ran');
    console.log(test.stdout.trim());
  }
} finally { fs.rmSync(classes,{force:true,recursive:true}); }
