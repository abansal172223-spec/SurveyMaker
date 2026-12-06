
const $ = id => document.getElementById(id);

let surveys = JSON.parse(localStorage.getItem("insightly_surveys")) || [];
let responses = JSON.parse(localStorage.getItem("insightly_responses")) || [];

let questions = [];
let editingId = null;
let currentSurvey = null;
let currentStep = 0;
let answers = {};
let surveyChart = null;
let ratingChart = null;

function saveData(){
    localStorage.setItem("insightly_surveys",JSON.stringify(surveys));
    localStorage.setItem("insightly_responses",JSON.stringify(responses));
}

function escapeHTML(value){
    return String(value ?? "").replace(/[&<>"']/g,c=>({
        "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);
}

function uid(){
    return Date.now().toString(36)+Math.random().toString(36).slice(2,7);
}

// =====================================
// NAVIGATION
// =====================================

function showView(id){
    document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));
    $(id).classList.add("active");

    document.querySelectorAll(".nav").forEach(n=>{
        n.classList.toggle("active",n.dataset.view===id);
    });

    if(id==="dashboard") renderDashboard();
    if(id==="surveys") renderSurveys();
    if(id==="responses") renderResponses();
    if(id==="analytics") renderAnalytics();
}

document.querySelectorAll(".nav").forEach(btn=>{
    btn.addEventListener("click",()=>showView(btn.dataset.view));
});

// =====================================
// SURVEY BUILDER
// =====================================

function newSurvey(){
    editingId=null;
    questions=[];
    $("surveyTitle").value="";
    $("surveyDescription").value="";
    $("surveyCategory").value="Customer satisfaction";
    $("surveyWelcome").value="We appreciate your time. Please share your feedback.";
    $("surveyThanks").value="Thank you for sharing your feedback!";
    renderQuestions();
    updatePreview();
    showView("builder");
}

function editSurvey(id){
    const survey=surveys.find(s=>s.id===id);
    if(!survey)return;

    editingId=id;
    questions=JSON.parse(JSON.stringify(survey.questions));
    $("surveyTitle").value=survey.title;
    $("surveyDescription").value=survey.description;
    $("surveyCategory").value=survey.category;
    $("surveyWelcome").value=survey.welcome;
    $("surveyThanks").value=survey.thanks;

    renderQuestions();
    updatePreview();
    showView("builder");
}

function addQuestion(){
    questions.push({
        id:uid(),
        title:"",
        type:"text",
        required:true,
        options:["Option 1","Option 2"]
    });
    renderQuestions();
    updatePreview();
}

$("addQuestion").addEventListener("click",addQuestion);

function renderQuestions(){
    $("questionCount").textContent=questions.length+" questions";

    $("questionEditor").innerHTML=questions.map((q,i)=>`
        <div class="question-card">
            <div class="question-top">
                <strong>QUESTION ${i+1}</strong>
                <button class="remove-question" onclick="removeQuestion('${q.id}')">Remove ✕</button>
            </div>
            <input placeholder="Write your question..." value="${escapeHTML(q.title)}"
                oninput="updateQuestion('${q.id}','title',this.value)">
            <label>Question type</label>
            <select onchange="updateQuestion('${q.id}','type',this.value)">
                ${[
                    ["text","Short answer"],
                    ["textarea","Long answer"],
                    ["radio","Single choice"],
                    ["checkbox","Multiple choice"],
                    ["rating","Rating (1–5)"],
                    ["yesno","Yes / No"]
                ].map(([v,l])=>`<option value="${v}" ${q.type===v?"selected":""}>${l}</option>`).join("")}
            </select>
            ${["radio","checkbox"].includes(q.type)?`
                <div class="question-options">
                    <label>Options (one per line)</label>
                    <textarea class="answer-text" rows="3"
                        oninput="updateQuestion('${q.id}','options',this.value.split('\\n'))">${escapeHTML(q.options.join("\n"))}</textarea>
                </div>`:""}
            <label><input type="checkbox" ${q.required?"checked":""}
                onchange="updateQuestion('${q.id}','required',this.checked)"> Required question</label>
        </div>
    `).join("");

    updatePreview();
}

function updateQuestion(id,key,value){
    const q=questions.find(q=>q.id===id);
    if(!q)return;
    q[key]=value;
    updatePreview();
}

function removeQuestion(id){
    questions=questions.filter(q=>q.id!==id);
    renderQuestions();
}

function updatePreview(){
    $("previewTitle").textContent=$("surveyTitle").value||"Your survey title";
    $("previewDescription").textContent=$("surveyDescription").value||"Your survey description will appear here.";

    $("previewQuestions").innerHTML=questions.map((q,i)=>`
        <div class="preview-question">${i+1}. ${escapeHTML(q.title||"Your question")}</div>
    `).join("");
}

["surveyTitle","surveyDescription"].forEach(id=>{
    $(id).addEventListener("input",updatePreview);
});

// =====================================
// SAVE SURVEY
// =====================================

$("saveSurvey").addEventListener("click",()=>{
    const title=$("surveyTitle").value.trim();

    if(!title){
        alert("Please enter a survey title.");
        return;
    }

    if(!questions.length){
        alert("Add at least one question.");
        return;
    }

    if(questions.some(q=>!q.title.trim())){
        alert("Please complete all question titles.");
        return;
    }

    if(questions.some(q=>
        ["radio","checkbox"].includes(q.type) &&
        q.options.filter(o=>String(o).trim()).length<2
    )){
        alert("Choice questions need at least two options.");
        return;
    }

    const survey={
        id:editingId||uid(),
        title,
        description:$("surveyDescription").value.trim(),
        category:$("surveyCategory").value,
        welcome:$("surveyWelcome").value.trim(),
        thanks:$("surveyThanks").value.trim(),
        questions:JSON.parse(JSON.stringify(questions)),
        status:"Active",
        created:editingId
            ?surveys.find(s=>s.id===editingId).created
            :new Date().toISOString()
    };

    if(editingId){
        const index=surveys.findIndex(s=>s.id===editingId);
        surveys[index]=survey;
    }else{
        surveys.unshift(survey);
    }

    saveData();
    alert("Survey saved successfully!");
    showView("surveys");
});

// =====================================
// SURVEY LIST
// =====================================

function renderSurveys(){
    const container=$("surveyList");

    if(!surveys.length){
        container.innerHTML=`<div class="panel empty">No surveys created yet. Create your first survey to get started.</div>`;
        return;
    }

    container.innerHTML=surveys.map(s=>{
        const count=responses.filter(r=>r.surveyId===s.id).length;
        return `
        <div class="survey-card">
            <span class="status">${s.status}</span>
            <h3>${escapeHTML(s.title)}</h3>
            <p>${escapeHTML(s.description||"No description provided.")}</p>
            <div class="card-meta">
                <span>${escapeHTML(s.category)}</span>
                <span>${count} responses</span>
            </div>
            <div class="card-actions">
                <button class="primary-btn" onclick="startSurvey('${s.id}')">Preview / Take</button>
                <button class="outline-btn" onclick="editSurvey('${s.id}')">Edit</button>
                <button class="outline-btn" onclick="toggleSurvey('${s.id}')">${s.status==="Active"?"Pause":"Activate"}</button>
                <button class="outline-btn" onclick="deleteSurvey('${s.id}')">Delete</button>
            </div>
        </div>`;
    }).join("");
}

function toggleSurvey(id){
    const survey=surveys.find(s=>s.id===id);
    if(!survey)return;
    survey.status=survey.status==="Active"?"Paused":"Active";
    saveData();
    renderSurveys();
}

function deleteSurvey(id){
    if(!confirm("Delete this survey and its saved responses?"))return;
    surveys=surveys.filter(s=>s.id!==id);
    responses=responses.filter(r=>r.surveyId!==id);
    saveData();
    renderSurveys();
}

// =====================================
// CLIENT SURVEY PLAYER
// =====================================

function startSurvey(id){
    currentSurvey=surveys.find(s=>s.id===id);

    if(!currentSurvey||currentSurvey.status!=="Active"){
        alert("This survey is not currently active.");
        return;
    }

    currentStep=-1;
    answers={};
    showView("takeSurvey");
    renderPlayer();
}

function renderPlayer(){
    const total=currentSurvey.questions.length;
    const stage=$("surveyStage");

    if(currentStep===-1){
        $("progressBar").style.width="0%";
        $("progressLabel").textContent="WELCOME";

        stage.innerHTML=`
            <p class="eyebrow">${escapeHTML(currentSurvey.category)}</p>
            <h2>${escapeHTML(currentSurvey.title)}</h2>
            <p>${escapeHTML(currentSurvey.welcome||currentSurvey.description)}</p>
            <p>${escapeHTML(currentSurvey.description)}</p>
            <button class="primary-btn" onclick="nextStep()">Start survey →</button>
        `;
        return;
    }

    if(currentStep>=total){
        finishSurvey();
        return;
    }

    const q=currentSurvey.questions[currentStep];
    const progress=(currentStep/total)*100;

    $("progressBar").style.width=progress+"%";
    $("progressLabel").textContent=`QUESTION ${currentStep+1} OF ${total}`;

    let input="";

    if(q.type==="text"){
        input=`<input class="answer-text" id="answerInput" value="${escapeHTML(answers[q.id]||"")}" placeholder="Type your answer...">`;
    }

    if(q.type==="textarea"){
        input=`<textarea class="answer-text" id="answerInput" rows="5" placeholder="Write your thoughts...">${escapeHTML(answers[q.id]||"")}</textarea>`;
    }

    if(q.type==="radio"||q.type==="checkbox"){
        input=(q.options||[]).filter(o=>String(o).trim()).map((option,i)=>{
            const checked=q.type==="radio"
                ?answers[q.id]===option
                :Array.isArray(answers[q.id])&&answers[q.id].includes(option);

            return `<label class="answer-option">
                <input type="${q.type}" name="choice" value="${escapeHTML(option)}" ${checked?"checked":""}>
                ${escapeHTML(option)}
            </label>`;
        }).join("");
    }

    if(q.type==="rating"){
        input=`<div class="rating-options">
            ${[1,2,3,4,5].map(n=>`
                <label><input type="radio" name="rating" value="${n}" ${answers[q.id]===n?"checked":""}> ${n} ★</label>
            `).join("")}
        </div>`;
    }

    if(q.type==="yesno"){
        input=["Yes","No"].map(option=>`
            <label class="answer-option">
                <input type="radio" name="choice" value="${option}" ${answers[q.id]===option?"checked":""}>
                ${option}
            </label>
        `).join("");
    }

    stage.innerHTML=`
        <h2>${escapeHTML(q.title)}</h2>
        <p>${q.required?"Required question":"Optional question"}</p>
        ${input}
        <div class="player-actions">
            <button class="outline-btn" onclick="previousStep()">← Back</button>
            <button class="primary-btn" onclick="nextStep()">Continue →</button>
        </div>
    `;
}

function collectAnswer(){
    const q=currentSurvey.questions[currentStep];

    if(q.type==="text"||q.type==="textarea"){
        return $("answerInput").value.trim();
    }

    if(q.type==="checkbox"){
        return [...document.querySelectorAll('input[name="choice"]:checked')]
            .map(input=>input.value);
    }

    const selected=document.querySelector(
        q.type==="rating"
            ?'input[name="rating"]:checked'
            :'input[name="choice"]:checked'
    );

    if(!selected)return q.type==="checkbox"?[]:"";

    return q.type==="rating"?Number(selected.value):selected.value;
}

function nextStep(){
    if(currentStep>=0){
        const q=currentSurvey.questions[currentStep];
        const value=collectAnswer();

        const empty=Array.isArray(value)?value.length===0:value==="";

        if(q.required&&empty){
            alert("Please answer this question before continuing.");
            return;
        }

        answers[q.id]=value;
    }

    currentStep++;
    renderPlayer();
}

function previousStep(){
    if(currentStep>0){
        currentStep--;
        renderPlayer();
    }else if(currentStep===0){
        currentStep=-1;
        renderPlayer();
    }
}

function finishSurvey(){
    const clientName=prompt("Please enter your name (optional):")||"Anonymous client";

    const response={
        id:uid(),
        surveyId:currentSurvey.id,
        surveyTitle:currentSurvey.title,
        client:clientName.trim().slice(0,100)||"Anonymous client",
        answers,
        submitted:new Date().toISOString()
    };

    responses.unshift(response);
    saveData();

    $("progressBar").style.width="100%";
    $("progressLabel").textContent="COMPLETED";

    $("surveyStage").innerHTML=`
        <div style="text-align:center;padding:35px 0">
            <div style="font-size:55px">✓</div>
            <h2>Thank you!</h2>
            <p>${escapeHTML(currentSurvey.thanks||"Your feedback has been submitted.")}</p>
            <button class="primary-btn" onclick="showView('dashboard')">Return to dashboard</button>
        </div>
    `;
}

// =====================================
// RESPONSE MANAGEMENT
// =====================================

function renderResponses(){
    const filter=$("responseFilter").value||"all";
    $("responseFilter").innerHTML=
        `<option value="all">All surveys</option>`+
        surveys.map(s=>`<option value="${s.id}">${escapeHTML(s.title)}</option>`).join("");
    $("responseFilter").value=surveys.some(s=>s.id===filter)?filter:"all";

    const search=($("responseSearch").value||"").toLowerCase();

    const filtered=responses.filter(r=>{
        const matchesSurvey=$("responseFilter").value==="all"||r.surveyId===$("responseFilter").value;
        const text=JSON.stringify(r).toLowerCase();
        return matchesSurvey&&text.includes(search);
    });

    $("responseList").innerHTML=filtered.length?filtered.map(r=>`
        <div class="response-item">
            <div>
                <strong>${escapeHTML(r.client)}</strong>
                <small>${escapeHTML(r.surveyTitle)} · ${new Date(r.submitted).toLocaleString()}</small>
            </div>
            <button onclick="viewResponse('${r.id}')">View details →</button>
        </div>
    `).join(""):`<div class="empty">No responses match your search.</div>`;
}

$("responseSearch").addEventListener("input",renderResponses);
$("responseFilter").addEventListener("change",renderResponses);

function viewResponse(id){
    const response=responses.find(r=>r.id===id);
    if(!response)return;

    const survey=surveys.find(s=>s.id===response.surveyId);
    const questionMap=new Map((survey?.questions||[]).map(q=>[q.id,q.title]));

    $("responseDetail").innerHTML=`
        <p class="muted">${escapeHTML(response.client)} · ${escapeHTML(response.surveyTitle)}</p>
        ${Object.entries(response.answers).map(([id,value])=>`
            <div class="detail-answer">
                <small>${escapeHTML(questionMap.get(id)||"Question")}</small>
                ${escapeHTML(Array.isArray(value)?value.join(", "):String(value))}
            </div>
        `).join("")}
    `;

    $("responseModal").classList.remove("hidden");
}

function closeModal(){
    $("responseModal").classList.add("hidden");
}

// =====================================
// CSV EXPORT
// =====================================

function exportResponses(){
    if(!responses.length){
        alert("There are no responses to export.");
        return;
    }

    const rows=[["Client","Survey","Submitted","Question","Answer"]];

    responses.forEach(r=>{
        const survey=surveys.find(s=>s.id===r.surveyId);
        const questions=survey?.questions||[];

        questions.forEach(q=>{
            const value=r.answers[q.id]??"";
            rows.push([
                r.client,r.surveyTitle,r.submitted,q.title,
                Array.isArray(value)?value.join("; "):String(value)
            ]);
        });
    });

    const csv=rows.map(row=>row.map(value=>
        '"'+String(value).replace(/"/g,'""')+'"'
    ).join(",")).join("\r\n");

    const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;
    a.download="insightly-responses.csv";
    a.click();
    URL.revokeObjectURL(url);
}

// =====================================
// DASHBOARD
// =====================================

function getRatings(){
    const values=[];

    responses.forEach(r=>{
        const survey=surveys.find(s=>s.id===r.surveyId);
        if(!survey)return;

        survey.questions.forEach(q=>{
            const value=r.answers[q.id];
            if(q.type==="rating"&&Number(value)>=1&&Number(value)<=5){
                values.push(Number(value));
            }
        });
    });

    return values;
}

function averageRating(){
    const ratings=getRatings();
    return ratings.length
        ?(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1)
        :"—";
}

function renderDashboard(){
    $("totalSurveys").textContent=surveys.length;
    $("totalResponses").textContent=responses.length;
    $("activeSurveys").textContent=surveys.filter(s=>s.status==="Active").length;
    $("averageRating").textContent=averageRating();

    $("recentSurveys").innerHTML=surveys.slice(0,5).map(s=>`
        <div class="survey-row">
            <div><strong>${escapeHTML(s.title)}</strong><small>${escapeHTML(s.category)}</small></div>
            <span class="status">${responses.filter(r=>r.surveyId===s.id).length} responses</span>
        </div>
    `).join("")||`<div class="empty">No surveys yet.</div>`;

    $("recentActivity").innerHTML=responses.slice(0,5).map(r=>`
        <div class="activity-row">
            <div><strong>${escapeHTML(r.client)}</strong><small>${escapeHTML(r.surveyTitle)}</small></div>
            <small>${new Date(r.submitted).toLocaleDateString()}</small>
        </div>
    `).join("")||`<div class="empty">No client submissions yet.</div>`;
}

// =====================================
// ANALYTICS
// =====================================

function renderAnalytics(){
    $("analyticsResponses").textContent=responses.length;
    $("analyticsSurveys").textContent=surveys.length;
    $("analyticsRating").textContent=averageRating();

    $("analyticsCompletion").textContent=responses.length
        ?"100% submitted"
        :"—";

    if(typeof Chart==="undefined")return;

    if(surveyChart)surveyChart.destroy();
    if(ratingChart)ratingChart.destroy();

    surveyChart=new Chart($("surveyChart"),{
        type:"bar",
        data:{
            labels:surveys.map(s=>s.title.length>18?s.title.slice(0,18)+"…":s.title),
            datasets:[{
                label:"Responses",
                data:surveys.map(s=>responses.filter(r=>r.surveyId===s.id).length),
                backgroundColor:"#68d9a8",
                borderRadius:6
            }]
        },
        options:{
            responsive:true,
            plugins:{legend:{display:false}},
            scales:{
                x:{ticks:{color:"#aab8cc"},grid:{display:false}},
                y:{beginAtZero:true,ticks:{precision:0,color:"#aab8cc"},grid:{color:"#ffffff10"}}
            }
        }
    });

    const ratings=getRatings();
    const counts=[1,2,3,4,5].map(n=>ratings.filter(v=>v===n).length);

    ratingChart=new Chart($("ratingChart"),{
        type:"doughnut",
        data:{
            labels:["1 star","2 stars","3 stars","4 stars","5 stars"],
            datasets:[{
                data:counts,
                backgroundColor:["#ef8b8b","#e9b17d","#e6d27c","#88b9ed","#68d9a8"],
                borderWidth:0
            }]
        },
        options:{
            responsive:true,
            plugins:{legend:{position:"bottom",labels:{color:"#bdc8d8"}}}
        }
    });

    const textAnswers=[];

    responses.forEach(r=>{
        const survey=surveys.find(s=>s.id===r.surveyId);
        if(!survey)return;

        survey.questions.forEach(q=>{
            const value=r.answers[q.id];
            if(typeof value==="string"&&value.trim().length>0&&q.type!=="yesno"){
                textAnswers.push(value);
            }
        });
    });

    $("feedbackHighlights").innerHTML=textAnswers.length
        ?textAnswers.slice(0,10).map(t=>`<div class="highlight">“${escapeHTML(t)}”</div>`).join("")
        :`<div class="empty">Written feedback will appear here after clients submit surveys.</div>`;
}

// =====================================
// INITIALIZE
// =====================================

function initialize(){
    renderDashboard();
    renderSurveys();
    renderResponses();
}

initialize();
