import template from '../src/template.json' with { type: 'json' };
import {freshenTemplate} from './template.mjs';

export function check(ok, status=400, message='Invalid request'){
  if(!ok) throw Object.assign(new Error(message),{status});
}

// Serialize mutations so a polling cursor never passes an uncommitted change.
async function transaction(pool, fn){
  const db=await pool.connect();
  try{
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(82340341)');
    const result=await fn(db);
    await db.query('COMMIT');
    return result;
  }catch(error){
    await db.query('ROLLBACK');
    throw error;
  }finally{db.release();}
}

export function initialize(pool){
  return transaction(pool,async db=>{
    await db.query(`
      CREATE TABLE IF NOT EXISTS mable_docs (
        path text PRIMARY KEY, body jsonb, version bigserial UNIQUE
      );
      CREATE TABLE IF NOT EXISTS mable_files (
        id uuid PRIMARY KEY, mime text NOT NULL, content bytea NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mable_people (
        identity_sub text PRIMARY KEY, id text UNIQUE NOT NULL,
        name text NOT NULL, role text NOT NULL DEFAULT 'contributor',
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    // Tombstones survive even when the last base is deleted.
    if((await db.query('SELECT 1 FROM mable_docs LIMIT 1')).rowCount)return;
    const tpl=freshenTemplate(structuredClone(template));
    const rows=['meta','tables','views','records'].flatMap(c=>tpl[c].map(({id,...body})=>({path:c+'/'+id,body})));
    await db.query('INSERT INTO mable_docs(path,body) SELECT path,body FROM jsonb_to_recordset($1) AS seed(path text,body jsonb)',[JSON.stringify(rows)]);
  });
}

export const inbox=user=>'data/users/'+user.id+'/inbox';
function validate(path,user){
  check(typeof path==='string' && (/^(meta|tables|views|records|comments|jobs|history)\/[a-zA-Z0-9_-]{1,150}$/.test(path) || path===inbox(user)),403,'Access denied');
}
export async function changes(pool,user,after){
  check(/^\d{1,18}$/.test(after));
  const {rows}=await pool.query(`SELECT * FROM mable_docs WHERE version>$1
    AND (path NOT LIKE 'data/%' OR path=$2) ORDER BY version`,[after,inbox(user)]);
  return {rows,cursor:rows.at(-1)?.version??after};
}
export async function get(pool,user,path){
  validate(path,user);
  const {rows}=await pool.query('SELECT * FROM mable_docs WHERE path=$1',[path]);
  return rows[0]??{path,body:null,version:'0'};
}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function merge(a,b){
  const out={...a};
  for(const [k,v] of Object.entries(b))out[k]=object(v)&&object(a[k])?merge(a[k],v):v;
  return out;
}
export function write(pool,user,{path,op,body,ifVersion}){
  validate(path,user);
  check(user.role!=='viewer'||path===inbox(user),403,'Read only');
  check(['set','update','delete'].includes(op));
  check(op==='delete'||(object(body)&&!Object.hasOwn(body,'id')));
  if(user.role==='bot'){
    check(/^(meta|tables|views|jobs|comments|records|history)\//.test(path)&&op!=='delete',403);
    check(typeof ifVersion==='string',400,'Provide ifVersion');
  }
  return transaction(pool,async db=>{
    const old=await get(db,user,path);
    if(ifVersion!==undefined)check(ifVersion===old.version,409,'Document changed');
    if(op==='update')check(old.body,404,'Document was removed');
    const value=op==='delete'?null:op==='set'?body:merge(old.body,body);
    if(path.startsWith('comments/')){
      check(!old.body||old.body.by===user.id,403,'Cannot change another author’s comment');
      if(value)value.by=user.id;
    }
    if(value&&path.startsWith('records/'))value.cb=old.body?.cb??user.id;
    if(value&&path.startsWith('jobs/')&&user.role!=='bot'){
      check(value.state==='queued'&&object(value.ask));
      value.ask.by=user.id;
    }
    check(Buffer.byteLength(JSON.stringify(value))<=262144,413,'Document exceeds 256 KiB');
    const {rows}=await db.query(`INSERT INTO mable_docs(path,body) VALUES ($1,$2)
      ON CONFLICT(path) DO UPDATE SET body=EXCLUDED.body,version=EXCLUDED.version RETURNING *`,[path,value]);
    return rows[0];
  });
}
