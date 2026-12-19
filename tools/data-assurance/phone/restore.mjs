// Operator-only recovery. No production write path or database argument.
// Return the same validated, access-disabled, in-memory database as restoreSnapshot.
import {randomBytes} from 'node:crypto';
import {restoreSnapshot,sealSnapshot} from '../rehearsal.mjs';
import {inspectArchive} from './keys.mjs';
import {validateSnapshot} from './records.mjs';

export async function restorePhoneCheckpoint({archive,sha256,copy,password}) {
  try {
    return await inspectArchive(archive,sha256,copy,password,snapshot => {
      validateSnapshot(snapshot);
      const temp = randomBytes(32);
      try { return restoreSnapshot(sealSnapshot(snapshot,temp),temp); }
      finally { temp.fill(0); }
    });
  } catch { throw Error('Recovery refused'); }
}
