(function(){
"use strict";
const app=document.querySelector("#achievements-app");
const badges=[
{id:"first-steps",title:"Первый шаг",description:"Завершён первый полный тест",image:"badge-first-steps.png"},
{id:"laurel-star",title:"Лавровая звезда",description:"Набрано 100% в полном тесте",image:"badge-laurel-star.png"},
{id:"historian",title:"Юный историк",description:"Пройдены тесты в трёх разных категориях",image:"badge-historian.png"},
{id:"patient-scholar",title:"Упорный исследователь",description:"Пройдено пять полных тестов",image:"badge-patient-scholar.png"}
];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function init(){
try{
const response=await fetch("./data/questions.json");if(!response.ok)throw new Error("Не удалось загрузить банк вопросов.");
const bank=await response.json(),history=await AndrixProgress.loadHistory(bank.questions),attempts=history.attempts||[];
const full=attempts.filter(a=>a.status==="completed"&&AndrixProgress.activityType(a)==="full");
const categories=new Set(attempts.filter(a=>a.status==="completed"&&AndrixProgress.activityType(a)==="category").map(a=>a.categoryId||a.category));
const earned={
"first-steps":full.length>=1,
"laurel-star":full.some(a=>Number(a.percent??(a.total?Math.round(a.correct/a.total*100):0))===100),
"historian":categories.size>=3,
"patient-scholar":full.length>=5
};
app.innerHTML=`<section class="achievement-section achievement-page-section"><div class="achievement-section-heading"><div><p class="eyebrow">Общий прогресс</p><h2>Коллекция наград</h2></div><span>${badges.filter(b=>earned[b.id]).length} / ${badges.length} получено</span></div><p class="achievement-page-summary">Награды рассчитываются по истории завершённых тестов.</p><div class="achievement-grid">${badges.map(b=>`<article class="achievement-card ${earned[b.id]?"is-earned":"is-locked"}"><img src="./assets/${b.image}" alt="" loading="lazy"><div><strong>${esc(b.title)}</strong><p>${esc(b.description)}</p></div><span class="achievement-state">${earned[b.id]?"Получено":"Ещё впереди"}</span></article>`).join("")}</div><p class="achievement-sync-status" role="status">${esc(history.error||"Показана история попыток на этом устройстве.")}</p></section>`;
}catch(e){app.innerHTML=`<p class="notice" role="alert">${esc(e.message)}</p>`;}
}
init();
})();
