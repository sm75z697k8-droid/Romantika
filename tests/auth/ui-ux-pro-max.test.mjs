import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const skill = fileURLToPath(new URL('../../.agents/skills/ui-ux-pro-max/', import.meta.url));
// Only copy the skill, not app files, git metadata, or any credentials.
const guard = String.raw`
import os, sys, runpy, pathlib
root = pathlib.Path.cwd().resolve()
stdlib = pathlib.Path(sys.base_prefix).resolve()
def within(p, base):
    return p == base or base in p.parents
def gate(event, args):
    if event.startswith(("socket.", "subprocess.", "ctypes.")) or event in ("os.system", "os.exec", "os.posix_spawn", "os.fork", "os.spawn", "os.remove", "os.rename", "os.mkdir", "os.rmdir", "os.chmod", "os.chown", "os.link", "os.symlink", "os.truncate", "os.chdir"):
        raise PermissionError("blocked " + event)
    if event == "open":
        path, mode, flags = args
        if isinstance(path, int):
            return
        p = pathlib.Path(os.fsdecode(path)).resolve()
        if flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND):
            raise PermissionError("blocked write")
        if not (within(p, root) or within(p, stdlib)):
            raise PermissionError("blocked read outside skill or Python installation")
sys.addaudithook(gate)
script = root / "skill" / "scripts" / "search.py"
sys.path.insert(0, str(script.parent))
sys.argv = [str(script), *sys.argv[1:]]
runpy.run_path(str(script), run_name="__main__")
`;

test('UI/UX Pro Max pinned skill: isolated read-only runtime smoke checks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'romantika-uiux-'));
  try {
    cpSync(skill, join(dir, 'skill'), { recursive: true });
    const query = (...args) => {
      const out = spawnSync('python3', ['-I', '-B', '-c', guard, ...args, '--json'], {
        cwd: dir, env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: dir, TMPDIR: dir, LANG: 'C.UTF-8' },
        encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 * 1024,
      });
      assert.ifError(out.error);
      assert.equal(out.status, 0, out.stderr);
      return JSON.parse(out.stdout);
    };
    const ux = query('mobile navigation', '--domain', 'ux');
    assert.ok(ux.results?.length, 'UX search returned no results');
    console.log('UX search:', ux.results.length, 'matches');
    const react = query('form validation', '--stack', 'react');
    assert.ok(react.results?.length, 'React search returned no results');
    console.log('React search:', react.results.length, 'matches');
    for(const [q,domain] of [['long token wrapping','ux'],['touch target size','ux'],['readable font size','ux']]){
      const hit=query(q,'--domain',domain);
      assert.ok(hit.results?.length,'C2 query returned no results: '+q);
      console.log('C2 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    const stack=query('label form controls','--stack','react');
    assert.ok(stack.results?.length,'C2 React query returned no results');
    console.log('C2 React search:',JSON.stringify(stack.results[0]).slice(0,380));
    for(const q of ['reduced motion','loading states','keyboard navigation']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'C3 query returned no results: '+q);
      console.log('C3 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    const focus=query('manage focus properly','--stack','react');
    assert.ok(focus.results?.length,'C3 focus query returned no results');
    console.log('C3 React search:',JSON.stringify(focus.results[0]).slice(0,380));
    for(const q of ['empty states','heading hierarchy','breakpoint testing']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'C4.1 query returned no results: '+q);
      console.log('C4.1 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['long token wrapping','color contrast','empty states']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'C4.2 query returned no results: '+q);
      console.log('C4.2 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['visual hierarchy','mobile first','progressive disclosure']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'C4.3 query returned no results: '+q);
      console.log('C4.3 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['focus not obscured','orientation support','layout shift']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'C4.4 query returned no results: '+q);
      console.log('C4.4 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['color contrast','focus states','safe area awareness']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'R1 query returned no results: '+q);
      console.log('R1 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['empty states','progressive disclosure','readable font size']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'R2 query returned no results: '+q);
      console.log('R2 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['spacing scale','weight hierarchy','number tabular']){
      const hit=query(q,'--domain','ux');
      assert.ok(hit.results?.length,'R3 query returned no results: '+q);
      console.log('R3 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));
    }
    for(const q of ['empty states','touch target size','visual hierarchy']){const hit=query(q,'--domain','ux');assert.ok(hit.results?.length,'S1 query returned no results: '+q);console.log('S1 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));}
    for(const q of ['heading hierarchy','long token wrapping','spacing scale']){const hit=query(q,'--domain','ux');assert.ok(hit.results?.length,'S2 query returned no results: '+q);console.log('S2 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));}
    for(const q of ['progressive disclosure','keyboard navigation','long token wrapping']){const hit=query(q,'--domain','ux');assert.ok(hit.results?.length,'S3 query returned no results: '+q);console.log('S3 UX search:',q,JSON.stringify(hit.results[0]).slice(0,380));}
    const design = query('fintech dashboard', '--design-system', '-p', 'Romantika');
    assert.ok(design.design_system && Object.keys(design.design_system).length > 3);
    assert.equal(design.persistence, null, 'No design persistence expected');
    console.log('Design system keys:', Object.keys(design.design_system).join(', '));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
