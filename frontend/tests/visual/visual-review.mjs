// Visual-only API fixtures, intercepted inside an isolated browser. Never touches a database.
// Run with a local Vite dev server: node tests/visual/visual-review.mjs
import { chromium } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
const out = process.env.VISUAL_OUTPUT ?? "qa-screenshots/visual-fixture";
await mkdir(out,{recursive:true});
const stamp="2026-12-20T08:00:00Z", org={id:"org-fixture",name:"Meridian Campus · visual fixture",slug:"meridian-fixture",role:"admin",is_active:true,description:"Synthetic visual review only",created_at:stamp,updated_at:stamp,membership_id:"member-1"};
const user={id:"user-fixture",email:"review@example.invalid",full_name:"Demo administrator",is_active:true,is_superuser:true};
const names=["Scanning Electron Microscope","HPLC Analytical System","UV-Vis Spectrophotometer","CAD Workstation 1","CAD Workstation 2","Lab Data Server","Core Campus Switch","Perimeter Firewall","Precision Multimeter","Dry-Well Calibrator","Laser Projector","UPS System","Network Storage","Retired Workstation"];
const assets=names.map((name,i)=>({id:"asset-"+i,organization_id:org.id,asset_code:"EDU-"+String(i+1).padStart(3,"0"),name,manufacturer:i<3?"Lab Instruments":"Demo Equipment",model:"Series "+(i+1),serial_number:"FIX-"+(100+i),description:"Synthetic equipment record for visual review.",category_id:i<3?"cat-lab":"cat-it",site_id:"site-1",department_id:"dept-1",currency:"USD",purchase_cost:i===0?195000:6500,criticality:i<3?"critical":i<7?"high":"medium",status:i===2?"in_maintenance":i===13?"retired":"active",acquisition_date:"2025-08-27",warranty_expiry:"2027-08-27",created_at:stamp,updated_at:stamp,created_by_user_id:user.id}));
assets[5].photo_url="fixture-photo";
const fixturePhoto = await readFile(new URL("../../src/assets/equipment-categories.webp",import.meta.url));
const list=data=>({data,count:data.length});
const findings=[{record_type:"work_order",record_id:"wo-1",asset_id:"asset-2",asset_code:assets[2].asset_code,asset_name:assets[2].name,asset_criticality:"critical",severity:"blocker",title:"Corrective maintenance",detail:"Recorded fault requires verification",recommended_action:"Resolve and verify work order",destination_route:"/maintenance"},{record_type:"compliance_requirement",record_id:"req-1",asset_id:"asset-1",asset_code:assets[1].asset_code,asset_name:assets[1].name,asset_criticality:"critical",severity:"blocker",title:"Calibration certificate expired",detail:"Evidence renewal required",recommended_action:"Renew certificate",destination_route:"/compliance"},{record_type:"preventive_schedule",record_id:"pm-1",asset_id:"asset-0",asset_code:assets[0].asset_code,asset_name:assets[0].name,asset_criticality:"critical",severity:"warning",title:"Calibration due",detail:"Preventive schedule due soon",recommended_action:"Schedule calibration",destination_route:"/maintenance"}];
const states=["attention_required","not_ready","not_ready","not_ready","not_ready",...Array(8).fill("insufficient_evidence"),"not_applicable"];
const readiness=assets.map((a,i)=>({asset_id:a.id,asset_code:a.asset_code,asset_name:a.name,lifecycle_status:a.status,criticality:a.criticality,state:states[i],evaluated_at:stamp,policy_version:"readiness-policy-v1",blockers:findings.filter(f=>f.asset_id===a.id&&f.severity==="blocker"),warnings:findings.filter(f=>f.asset_id===a.id&&f.severity==="warning"),supporting_evidence:[],explanation:states[i]==="insufficient_evidence"?"No recorded operational evidence.":"Review recorded evidence and outstanding actions."}));
const schedules=[{id:"pm-1",asset_id:"asset-0",title:"Quarterly precision calibration",next_due_date:"2027-01-01",interval_unit:"months",interval_value:3,is_active:true},{id:"pm-2",asset_id:"asset-1",title:"Monthly filter and thermal inspection",next_due_date:"2026-12-16",interval_unit:"months",interval_value:1,is_active:true}];
const costs=assets.slice(0,5).map(a=>({asset_id:a.id,asset_code:a.asset_code,asset_name:a.name,currency:"USD",acquisition_cost:String(a.purchase_cost),preventive_maintenance_cost:"420",corrective_repair_cost:"185",other_expense_cost:"120",total_recorded_ownership_cost:String(a.purchase_cost+725),repair_frequency:1,has_missing_cost_data:false}));
const events=assets.slice(0,6).map((a,i)=>({id:"ev-"+i,asset_id:a.id,asset_code:a.asset_code,organization_id:org.id,event_type:i<2?"document_uploaded":"registered",summary:i<2?"Synthetic calibration certificate uploaded":"Asset registered in demo inventory",actor_email:user.email,created_at:stamp}));
const complianceStates=["valid","expiring_soon","expired","missing","pending_verification"];
function payload(path,url){
 if(path==="/users/me")return user;
 if(path==="/users/")return list([user,{...user,id:"u2",email:"auditor@example.invalid",full_name:"Demo auditor",is_superuser:false}]);
 if(path==="/organizations/")return list([org]);
 const p=path.replace("/organizations/"+org.id,"");
 if(p==="")return org;
 if(p==="/sites")return list([{id:"site-1",name:"North Science Wing",code:"NSW",is_active:true}]);
 if(p==="/departments")return list([{id:"dept-1",name:"Metrology Lab",code:"MET",site_id:"site-1",is_active:true}]);
 if(p==="/members")return list([]);
 if(p==="/asset-categories")return list([{id:"cat-lab",name:"Laboratory instruments"},{id:"cat-it",name:"Computers"}]);
 if(p==="/assets"){const lim=Number(url.searchParams.get("limit")||100);return {...list(assets.slice(0,lim)),count:assets.length,summary:{total:14,active:12,in_maintenance:1,retired:1,draft:0}};}
 if(p==="/readiness")return {evaluated_at:stamp,policy_version:"readiness-policy-v1",summary:{ready:0,attention_required:1,not_ready:4,insufficient_evidence:8,not_applicable:1},assets:readiness};
 if(p==="/actions")return {evaluated_at:stamp,policy_version:"readiness-policy-v1",blocker_count:2,warning_count:1,items:findings};
 if(p==="/preventive-schedules")return list(schedules);
 if(p==="/work-orders")return list([{id:"wo-1",asset_id:"asset-2",wo_number:"WO-0001",title:"Corrective maintenance",description:"Inspect recorded fault",priority:"critical",status:"in_progress",currency:"USD",created_at:stamp},{id:"wo-2",asset_id:"asset-1",wo_number:"WO-0002",title:"Calibration check",description:"Inspect measurement drift",priority:"high",status:"open",currency:"USD",created_at:stamp}]);
 if(p==="/inspections"||p==="/maintenance-records"||p==="/compliance/requirements")return list([]);
 if(p==="/transfers")return list([{id:"transfer-1",asset_id:"asset-4",from_site_id:"site-1",to_site_id:"site-1",reason:"Reassign to metrology",status:"pending",created_at:stamp},{id:"transfer-2",asset_id:"asset-0",from_site_id:"site-1",to_site_id:"site-1",reason:"Initial handover",status:"completed",created_at:stamp}]);
 if(p==="/compliance/overview")return {summary:{valid:1,expiring_soon:1,expired:1,missing:1,pending_verification:1,rejected:0,not_applicable:0},items:complianceStates.map((state,i)=>({asset_id:assets[i].id,asset_code:assets[i].asset_code,asset_name:assets[i].name,requirement_id:"req-"+i,requirement_title:"Calibration evidence",is_mandatory:true,state,expiry_date:"2027-01-01"}))};
 if(p==="/costs/summary")return {currency_totals:[{currency:"USD",acquisition_total:"374350",preventive_total:"420",corrective_total:"185",other_total:"420",total_recorded_ownership:"375375"}],monthly_expenditure:[],highest_cost_assets:costs,assets_with_missing_costs:0};
 if(p==="/costs/scenarios")return [];
 if(p==="/audit")return {items:events,total:events.length};
 if(p.startsWith("/reports/"))return {title:"Asset inventory report",definition:"Synthetic visual fixture",columns:["Asset code","Name","Status","Criticality","Currency","Purchase cost"],rows:assets.map(a=>[a.asset_code,a.name,a.status,a.criticality,a.currency,String(a.purchase_cost)]),summary:{}};
 const m=p.match(/^\/assets\/(asset-\d+)(?:\/(.*))?$/);
 if(m){const i=Number(m[1].split("-")[1]);if(!m[2])return assets[i];if(m[2]==="events")return list(events.filter(e=>e.asset_id===m[1]));if(m[2]==="readiness")return readiness[i];if(m[2]==="costs")return costs[i]??costs[0];if(m[2]==="documents")return list([]);}
 return undefined;
}
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
const errors=[],missing=new Set();
const pages=[["overview","/"],["assets","/assets"],["passport","/assets/asset-0"],["readiness","/readiness"],["maintenance","/maintenance"],["transfers","/transfers"],["compliance","/compliance"],["costs","/costs"],["reports","/reports"],["audit","/audit"],["organization","/organizations"],["admin","/admin"]];
for(const theme of ["light","dark"]){
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce"});
 await context.addInitScript(theme=>{localStorage.setItem("access_token","visual-fixture-only");localStorage.setItem("vite-ui-theme",theme)},theme);
 await context.route("**/api/v1/**",async route=>{const url=new URL(route.request().url());if(route.request().method()==="GET"&&url.pathname.endsWith("/assets/asset-5/photo")){await route.fulfill({status:200,contentType:"image/webp",body:fixturePhoto});return;}const data=route.request().method()==="GET"?payload(url.pathname.replace("/api/v1",""),url):undefined;if(data===undefined)missing.add(route.request().method()+" "+url.pathname);await route.fulfill({status:data===undefined?404:200,contentType:"application/json",body:JSON.stringify(data??{detail:"Unimplemented visual fixture"})})});
 const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
 for(const [name,path] of pages){await page.goto("http://127.0.0.1:8080"+path);await page.waitForTimeout(850);await page.screenshot({path:out+"/"+name+"-"+theme+".png",animations:"disabled"});const headings=await page.locator("h1").allTextContents();if(!headings.length)errors.push(theme+" "+name+" missing page heading");console.log(theme,name,headings,page.url());
 if(name==="overview"){const nav=page.getByRole("button",{name:"Toggle navigation sidebar"});await nav.click();await page.waitForTimeout(250);const collapsed=await page.locator('[data-slot="sidebar"]').first().getAttribute("data-state");if(collapsed!=="collapsed")errors.push("Sidebar did not collapse: "+collapsed);await page.reload();await page.waitForTimeout(450);if(await page.locator('[data-slot="sidebar"]').first().getAttribute("data-state")!=="collapsed")errors.push("Sidebar collapse not retained");await nav.click();}
 if(name==="assets"){await page.getByRole("button",{name:"Table view"}).click();if(!await page.locator("table").count())errors.push("Asset table not displayed");await page.getByRole("button",{name:"Gallery view"}).click();if(!await page.locator(".ao-gallery-item").count())errors.push("Asset gallery not displayed");}
 if(name==="readiness"){await page.getByRole("button",{name:"Not ready 4",exact:false}).click();if(await page.getByText("Not Ready",{exact:true}).count()<1)errors.push("Readiness filter did not render");}
 }
 if(theme==="light"){await page.setViewportSize({width:390,height:844});await page.goto("http://127.0.0.1:8080/");await page.waitForTimeout(1000);await page.screenshot({path:out+"/overview-mobile.png"});}
 await context.close();
}
await browser.close();
console.log({errors,unhandled:[...missing]});
if(errors.length || missing.size)process.exitCode=1;
