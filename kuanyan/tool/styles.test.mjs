import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSearchIntent,STYLE_FEATURES} from './intent.mjs';
import {reconcileVisualReview} from './local-fashion-ai.mjs';
import {sanitizeAIReview} from './ai-queue.mjs';
import {createJob,MAX_BRANDS_PER_JOB} from './jobs.mjs';
import {memoryBucket} from './test-bucket.mjs';

test('every style chip maps to an executable search and stays distinct from fabric and category',()=>{
 for(const style of STYLE_FEATURES){const intent=parseSearchIntent(style.label);assert.ok(intent.styleFeatures.includes(style.id),style.label);assert.ok(intent.primary);assert.doesNotMatch(intent.primary,/[\u4e00-\u9fa5]/)}
 const intent=parseSearchIntent('叠穿 罗纹 吊带，不要复古');assert.equal(intent.category,'cami_top');assert.deepEqual(intent.styleFeatures,['layered']);assert.ok(intent.features.includes('ribbed'));assert.ok(intent.excludedFeatures.includes('vintage'));assert.match(intent.primary,/ribbed.*layered.*cami/);
 for(const q of ['假两件','假叠穿','faux layered']){assert.ok(parseSearchIntent(q).features.includes('faux_layered'));assert.ok(!parseSearchIntent(q).features.includes('layered'))}
});
test('styles enter visual review and persistence, and cannot override wrong category or absent features',()=>{
 const intent=parseSearchIntent('叠穿吊带');const rank={category:'cami_top',margin:.03,ranked:[]};
 const base={category:'cami_top',mainItemVisible:true,straps:'thin',garmentLength:'hip',sleeves:'sleeveless',neckline:'V',silhouette:'regular',uncertainties:[],evidence:'吊带与外罩衬衫形成可见覆盖层次',visibleDetails:[]};
 for(const [status,decision]of [['visible','accepted'],['absent','rejected'],['unclear','needs_review']]){
  const review=reconcileVisualReview(intent,rank,{...base,fabricFeatures:[{id:'layered',status,evidence:'核对服装的覆盖层次'}]},{});assert.equal(review.decision,decision);assert.equal(sanitizeAIReview(review).fabricFeatures[0].kind,'style');
 }
 assert.equal(reconcileVisualReview(intent,rank,{...base,category:'dress',fabricFeatures:[{id:'layered',status:'visible',evidence:'层次清楚'}]},{}).decision,'rejected');
});
test('search tasks accept 200 distinct eligible brands, deduplicate selection, reject 201 and preserve progress',async()=>{
 const bucket=memoryBucket();for(let i=0;i<201;i++)await bucket.put('brands/custom-'+i+'.json',JSON.stringify({id:'custom-'+i,name:'Custom '+i,url:'https://fashion-example.com/brand-'+i,enabled:true,groups:['女装']}));
 const ids=Array.from({length:200},(_,i)=>'custom-'+i),body={query:'叠穿吊带',group:'女装',season:'27SS',brandIds:[...ids,ids[0]]};
 const job=await createJob(bucket,body);assert.equal(MAX_BRANDS_PER_JOB,200);assert.equal(job.sources.length,200);assert.equal(new Set(job.brandIds).size,200);assert.equal(job.sources[199].status,'pending');
 const saved=await (await bucket.get('records/'+job.id+'.json')).json();assert.equal(saved.sources.length,200);assert.deepEqual(saved.intent.styleFeatures,['layered']);
 await assert.rejects(createJob(bucket,{...body,brandIds:[...ids,'custom-200']}),/最多200/);
});
