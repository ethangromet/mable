import {createHash} from 'node:crypto';

const ID=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

// Keep a stable Mable id that is safe in inbox paths. Opaque identity subjects are hashed.
export function mableIdFor(sub){
  if(typeof sub!=='string'||!sub)throw new Error('Missing identity subject');
  if(ID.test(sub)&&sub!=='grok')return sub;
  return 'u'+createHash('sha256').update(sub).digest('hex').slice(0,32);
}

export function displayName(identity){
  const name=typeof identity?.name==='string'?identity.name.trim():'';
  return name?name.slice(0,80):'Member';
}

export async function upsertPerson(pool,identity){
  const id=mableIdFor(identity.sub),name=displayName(identity);
  const {rows:[person]}=await pool.query(`
    INSERT INTO mable_people(identity_sub,id,name,role)
    VALUES ($1,$2,$3,'contributor')
    ON CONFLICT (identity_sub) DO UPDATE SET name=EXCLUDED.name,updated_at=now()
    RETURNING id,name,role`,[identity.sub,id,name]);
  return person;
}

export async function listPeople(pool){
  const {rows}=await pool.query('SELECT id,name FROM mable_people ORDER BY name,id');
  return rows;
}
