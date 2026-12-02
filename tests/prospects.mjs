import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createTestDatabase} from '../scripts/local-test-db.mjs';
import {saveContactFollowup} from '../server/contact-workflow.mjs';
const {sql,db}=await createTestDatabase();
try{
 const id='00000000-0000-4000-8000-0000000000aa',actor={id:'00000000-0000-4000-8000-0000000000bb'};
 await sql`INSERT INTO platform_state(key,value) VALUES(${'contact-request:'+id},${JSON.stringify({id,reference:'SP-TEST',name:'Cabinet Test',email:'test@example.com',reason:'Tiers payant',status:'new'})}::jsonb)`;
 // Notes and the linked client cabinet are stored on the prospect file.
 let lead=await saveContactFollowup(sql,{id,status:'confirmed',mode:'recap',recap:'',notes:'Appel du 2/12'},actor);
 assert.equal(lead.status,'confirmed');assert.equal(lead.notes,'Appel du 2/12');assert.equal(lead.cabinet_id,undefined);
 const cabinet='00000000-0000-4000-8000-0000000000cc';
 lead=await saveContactFollowup(sql,{id,status:'closed',mode:'recap',recap:'',cabinet_id:cabinet},actor);
 assert.equal(lead.cabinet_id,cabinet);assert.equal(lead.notes,'Appel du 2/12','notes are kept when omitted');
 lead=await saveContactFollowup(sql,{id,status:'closed',mode:'recap',recap:'',cabinet_id:'not-a-uuid'},actor);assert.equal(lead.cabinet_id,null);
 await assert.rejects(()=>saveContactFollowup(sql,{id,status:'closed',notes:'x'.repeat(10001)},actor));
 await assert.rejects(()=>saveContactFollowup(sql,{id,status:'bogus'},actor));
 // Prospect path: no self sign-up entry on the public site.
 const portal=await readFile(new URL('../src/Portal.tsx',import.meta.url),'utf8'),contact=await readFile(new URL('../src/PublicContact.tsx',import.meta.url),'utf8');
 assert.ok(!portal.includes('Créer mon compte cabinet'));assert.ok(!contact.includes('Créer mon espace'));
 const admin=await readFile(new URL('../src/AdminConsole.tsx',import.meta.url),'utf8');
 assert.ok(admin.includes('label: "Prospects"')&&admin.includes('label: "Planning & tâches"'));assert.ok(!admin.includes('label: "Tâches des cabinets"'));
 console.log('PASS: prospect notes and client cabinet link, validation, no public self sign-up, simplified admin menu.');
}finally{await db.close();}
