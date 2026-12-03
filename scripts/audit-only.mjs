// Audit-only branch: always terminate before the Cloudflare deploy command.
import {spawnSync} from 'node:child_process';
const result=spawnSync('bun',['audit'],{stdio:'inherit'});
console.log('ROMANTIKA_AUDIT_EXIT '+String(result.status));
if(result.error)console.log('ROMANTIKA_AUDIT_RUNNER_ERROR '+result.error.code);
console.log('AUDIT_ONLY: intentionally stopping build before deployment');
process.exit(1);
