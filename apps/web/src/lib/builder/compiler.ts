import { normalizeFeatureItems, renderSkillIconSvg } from '@/lib/builder/skills';
import type { BuilderBlock, BuilderDocument, BuilderPage, BuilderTheme } from '@/lib/builder/types';

export interface CompiledBuilderFile {
  relativePath: string;
  content: string;
}

export function escapeHtml(value: unknown): string {
  const str = typeof value === 'string' ? value : String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHref(rawUrl: unknown, fallback = '#'): string {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  ) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeColor(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return fallback;
}

export function pagePathToFilePath(pagePath: string): string {
  const cleaned = pagePath.replace(/^\/+|\/+$/g, '');
  if (!cleaned) return 'index.html';
  return `${cleaned}.html`;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function isReservationFormConfig(props: Record<string, unknown>): boolean {
  if (props.formMode === 'reservation') return true;
  if (props.formMode === 'contact') return false;
  const combined = `${asString(props.heading)} ${asString(props.subtext)} ${asString(props.buttonLabel)}`;
  return /reserv|book\s+table|table\s+request|appointment|party\s+size/i.test(combined);
}

function renderSiteRuntimeScript(): string {
  return `<script data-cloudnest-runtime="1">(function(){
function initAnchors(){
  document.addEventListener("click",function(e){
    var link=e.target&&e.target.closest?e.target.closest('a[href^="#"]'):null;
    if(!link)return;
    var href=link.getAttribute("href")||"";
    if(!href||href.charAt(0)!=="#")return;
    e.preventDefault();
    var targetId=href.slice(1);
    if(!targetId){window.scrollTo({top:0,behavior:"smooth"});return;}
    var target=document.getElementById(targetId);
    if(!target)return;
    target.scrollIntoView({behavior:"smooth",block:"start"});
    try{history.replaceState(null,"","#"+targetId);}catch(err){}
    var planTitle=link.getAttribute("data-cn-plan");
    if(planTitle&&targetId==="contact"){
      var msgField=target.querySelector('textarea[name="message"]');
      if(msgField&&!msgField.value.trim()){
        msgField.value="Interested in: "+planTitle;
      }
    }
  });
}
function initGallery(){
  var triggers=Array.prototype.slice.call(document.querySelectorAll('[data-cn-lightbox="1"]'));
  if(!triggers.length)return;
  var modal=document.createElement("div");
  modal.className="cn-lightbox";
  modal.setAttribute("role","dialog");
  modal.setAttribute("aria-modal","true");
  modal.setAttribute("aria-label","Image preview");
  modal.innerHTML='<div class="cn-lightbox-dialog"><button type="button" class="cn-lightbox-close" aria-label="Close image preview">&times;</button><img class="cn-lightbox-img" alt="" /><div class="cn-lightbox-bar"><span class="cn-lightbox-caption"></span><div class="cn-lightbox-nav"><button type="button" class="cn-btn cn-btn-secondary" data-cn-prev="1">Prev</button><button type="button" class="cn-btn cn-btn-secondary" data-cn-next="1">Next</button></div></div></div>';
  document.body.appendChild(modal);
  var imgEl=modal.querySelector(".cn-lightbox-img");
  var capEl=modal.querySelector(".cn-lightbox-caption");
  var closeBtn=modal.querySelector(".cn-lightbox-close");
  var prevBtn=modal.querySelector('[data-cn-prev="1"]');
  var nextBtn=modal.querySelector('[data-cn-next="1"]');
  var activeIdx=0;
  function show(idx){
    if(!triggers.length)return;
    activeIdx=(idx+triggers.length)%triggers.length;
    var t=triggers[activeIdx];
    imgEl.src=t.getAttribute("data-cn-src")||"";
    var cap=t.getAttribute("data-cn-caption")||"Gallery image";
    imgEl.alt=cap;
    capEl.textContent=cap;
    var multi=triggers.length>1;
    prevBtn.style.display=multi?"inline-flex":"none";
    nextBtn.style.display=multi?"inline-flex":"none";
  }
  function close(){
    modal.classList.remove("is-open");
    document.body.style.overflow="";
  }
  triggers.forEach(function(btn,i){
    var inlineImg=btn.querySelector("img");
    if(inlineImg){
      inlineImg.addEventListener("error",function(){
        inlineImg.alt=(inlineImg.alt||"Image")+" (unavailable)";
      });
    }
    btn.addEventListener("click",function(){
      show(i);
      modal.classList.add("is-open");
      document.body.style.overflow="hidden";
      closeBtn.focus();
    });
  });
  closeBtn.addEventListener("click",close);
  prevBtn.addEventListener("click",function(){show(activeIdx-1);});
  nextBtn.addEventListener("click",function(){show(activeIdx+1);});
  modal.addEventListener("click",function(e){if(e.target===modal)close();});
  document.addEventListener("keydown",function(e){
    if(!modal.classList.contains("is-open"))return;
    if(e.key==="Escape")close();
    else if(e.key==="ArrowLeft")show(activeIdx-1);
    else if(e.key==="ArrowRight")show(activeIdx+1);
  });
}
function localTodayStr(){
  var now=new Date();
  var y=now.getFullYear();
  var m=String(now.getMonth()+1).padStart(2,"0");
  var d=String(now.getDate()).padStart(2,"0");
  return y+"-"+m+"-"+d;
}
function resolveSiteSlug(){
  var meta=document.querySelector('meta[name="cloudnest-site-slug"]');
  if(meta&&meta.getAttribute("content"))return meta.getAttribute("content").trim();
  var m=location.pathname.match(/^\\/s\\/([^\\/]+)/);
  if(m&&m[1])return decodeURIComponent(m[1]);
  return "";
}
function resolveFormEndpoint(){
  var meta=document.querySelector('meta[name="cloudnest-form-endpoint"]');
  if(meta&&meta.getAttribute("content"))return meta.getAttribute("content").trim();
  return "/api/forms/submit";
}
function setFeedback(box,kind,text){
  box.setAttribute("data-kind",kind);
  box.textContent=text;
  box.hidden=false;
}
function initForms(){
  var forms=document.querySelectorAll('[data-cn-form="1"]');
  var today=localTodayStr();
  forms.forEach(function(form){
    var dateInput=form.querySelector('input[name="reservationDate"]');
    if(dateInput&&!dateInput.getAttribute("min"))dateInput.setAttribute("min",today);
    var feedback=form.querySelector(".cn-form-feedback");
    var submitBtn=form.querySelector('button[type="submit"]');
    var defaultBtnText=submitBtn?submitBtn.textContent:"Submit";
    form.addEventListener("submit",async function(e){
      e.preventDefault();
      if(form.dataset.submitting==="1")return;
      if(feedback){feedback.hidden=true;feedback.textContent="";}
      var controls=form.querySelectorAll("input,textarea,select");
      controls.forEach(function(el){el.removeAttribute("aria-invalid");});
      var formType=form.getAttribute("data-cn-form-type")||"contact";
      var recipientEmail=form.getAttribute("data-cn-recipient")||"";
      var nameEl=form.querySelector('input[name="name"]');
      var emailEl=form.querySelector('input[name="email"]');
      var msgEl=form.querySelector('textarea[name="message"]');
      var guestsEl=form.querySelector('input[name="guests"]');
      var hpEl=form.querySelector('input[name="_cn_hp_trap"]');
      var tokenMeta=document.querySelector('meta[name="cloudnest-form-token"]');
      var formToken=tokenMeta?(tokenMeta.getAttribute("content")||""):"";
      var nameVal=nameEl?nameEl.value.trim():"";
      var emailVal=emailEl?emailEl.value.trim():"";
      var msgVal=msgEl?msgEl.value.trim():"";
      var dateVal=dateInput?dateInput.value.trim():"";
      var guestsVal=guestsEl?Number(guestsEl.value):null;
      function failField(el,msg){
        if(el){el.setAttribute("aria-invalid","true");el.focus();}
        if(feedback)setFeedback(feedback,"error",msg);
      }
      if(nameVal.length<2){failField(nameEl,"Please enter your full name (at least 2 characters).");return;}
      if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(emailVal)){failField(emailEl,"Please enter a valid email address.");return;}
      if(formType==="reservation"){
        if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(dateVal)){failField(dateInput,"Please select a preferred reservation date.");return;}
        if(dateVal<localTodayStr()){failField(dateInput,"Please choose today or a future date for your reservation.");return;}
        if(!Number.isInteger(guestsVal)||guestsVal<1||guestsVal>20){failField(guestsEl,"Please enter between 1 and 20 guests.");return;}
      }else{
        if(msgVal.length<5){failField(msgEl,"Please enter a short message (at least 5 characters).");return;}
      }
      if(location.pathname.indexOf("/files/preview/")!==-1){
        if(feedback)setFeedback(feedback,"info","All fields validated cleanly. Live form submissions are disabled inside workspace preview and become active on the published site URL.");
        return;
      }
      var slug=resolveSiteSlug();
      if(!slug){
        if(feedback)setFeedback(feedback,"error","Unable to identify published site slug for form submission.");
        return;
      }
      form.dataset.submitting="1";
      if(submitBtn){submitBtn.disabled=true;submitBtn.textContent="Submitting...";}
      try{
        var res=await fetch(resolveFormEndpoint(),{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            slug:slug,
            formType:formType,
            name:nameVal,
            email:emailVal,
            message:msgVal,
            reservationDate:formType==="reservation"?dateVal:null,
            guests:formType==="reservation"?guestsVal:null,
            recipientEmail:recipientEmail||null,
            pagePath:location.pathname,
            _cn_hp_trap:hpEl?hpEl.value:"",
            formToken:formToken
          })
        });
        var payload=null;
        try{payload=await res.json();}catch(err){}
        if(!res.ok){
          var errMsg=(payload&&payload.error)?payload.error:("Submission failed (HTTP "+res.status+"). Please try again.");
          if(feedback)setFeedback(feedback,"error",errMsg);
          return;
        }
        form.reset();
        if(guestsEl)guestsEl.value="2";
        var okMsg=(payload&&payload.message)?payload.message:"Request recorded for review by the site owner.";
        if(feedback)setFeedback(feedback,"success",okMsg);
      }catch(err){
        if(feedback)setFeedback(feedback,"error","Network error while sending your request. Please try again.");
      }finally{
        delete form.dataset.submitting;
        if(submitBtn){submitBtn.disabled=false;submitBtn.textContent=defaultBtnText;}
      }
    });
  });
}
function initNavToggle(){
  var header=document.querySelector(".cn-navbar");
  if(!header)return;
  var btn=header.querySelector(".cn-nav-toggle");
  var nav=header.querySelector('[data-cn-nav-links="1"]');
  if(!btn||!nav)return;
  btn.addEventListener("click",function(){
    var open=nav.classList.toggle("is-open");
    btn.setAttribute("aria-expanded",open?"true":"false");
  });
  nav.addEventListener("click",function(e){
    if(e.target&&e.target.closest&&e.target.closest("a")){
      nav.classList.remove("is-open");
      btn.setAttribute("aria-expanded","false");
    }
  });
}
function initFilterBars(){
  var bars=document.querySelectorAll('[data-cn-filter-bar="1"]');
  bars.forEach(function(bar){
    var section=bar.closest("section");
    if(!section)return;
    var cards=Array.prototype.slice.call(section.querySelectorAll("[data-cn-filter-cat-item]"));
    var buttons=Array.prototype.slice.call(bar.querySelectorAll("[data-cn-filter-value]"));
    var statusEl=section.querySelector('[data-cn-filter-status="1"]');
    bar.addEventListener("click",function(e){
      var btn=e.target&&e.target.closest?e.target.closest("[data-cn-filter-value]"):null;
      if(!btn)return;
      var chosen=btn.getAttribute("data-cn-filter-value")||"all";
      buttons.forEach(function(b){
        var active=b===btn;
        b.classList.toggle("is-active",active);
        b.setAttribute("aria-pressed",active?"true":"false");
      });
      var visibleCount=0;
      cards.forEach(function(card){
        var cat=card.getAttribute("data-cn-filter-cat-item")||"";
        var show=chosen==="all"||cat===chosen;
        card.style.display=show?"":"none";
        if(show)visibleCount+=1;
      });
      if(statusEl){
        statusEl.textContent=chosen==="all"?"Showing all "+visibleCount+" items":visibleCount+" item"+(visibleCount===1?"":"s")+" in "+chosen;
      }
    });
  });
}
function initCart(){
  var trays=document.querySelectorAll("[data-cn-cart-tray]");
  if(!trays.length)return;
  var items=[];
  function parseNum(str){var m=String(str||"").replace(/,/g,"").match(/([0-9]+(?:\\.[0-9]+)?)/);return m?Number(m[1]):0;}
  function render(){
    var count=items.reduce(function(a,i){return a+i.qty;},0);
    var total=items.reduce(function(a,i){return a+(parseNum(i.price)*i.qty);},0);
    trays.forEach(function(tray){
      var countEl=tray.querySelector("[data-cn-cart-count]");
      var totalEl=tray.querySelector("[data-cn-cart-total]");
      var listEl=tray.querySelector("[data-cn-cart-items]");
      var checkoutBtn=tray.querySelector("[data-cn-cart-checkout]");
      if(countEl)countEl.textContent=String(count);
      if(totalEl)totalEl.textContent="$"+total.toFixed(2);
      if(checkoutBtn)checkoutBtn.disabled=count===0;
      if(listEl){
        listEl.innerHTML=items.length===0?"<span style='color:var(--cn-muted);font-size:13px;'>Your demo bag is empty. Add items above to prepare an order enquiry.</span>":items.map(function(entry,idx){
          return "<div class='cn-cart-row'><span>"+entry.title+" x"+entry.qty+" ("+(entry.price||"Sample")+")</span><button type='button' class='cn-cart-rm' data-cn-rm='"+idx+"' aria-label='Remove item'>Remove</button></div>";
        }).join("");
        listEl.querySelectorAll("[data-cn-rm]").forEach(function(rmBtn){
          rmBtn.addEventListener("click",function(){
            var idx=Number(rmBtn.getAttribute("data-cn-rm"));
            items.splice(idx,1);
            render();
          });
        });
      }
    });
  }
  document.querySelectorAll("[data-cn-add-cart]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var title=btn.getAttribute("data-cn-title")||"Item";
      var price=btn.getAttribute("data-cn-price")||"";
      var found=items.find(function(x){return x.title===title;});
      if(found)found.qty+=1;else items.push({title:title,price:price,qty:1});
      btn.textContent="Added to Bag";
      setTimeout(function(){btn.textContent="Add to Bag (Demo)";},900);
      render();
    });
  });
  trays.forEach(function(tray){
    var checkoutBtn=tray.querySelector("[data-cn-cart-checkout]");
    var clearBtn=tray.querySelector("[data-cn-cart-clear]");
    if(clearBtn)clearBtn.addEventListener("click",function(){items=[];render();});
    if(checkoutBtn)checkoutBtn.addEventListener("click",function(){
      if(!items.length)return;
      var msgEl=document.querySelector('#contact textarea[name="message"]');
      var summary=items.map(function(i){return i.title+" x"+i.qty+(i.price?" ("+i.price+")":"");}).join(", ");
      if(msgEl){
        msgEl.value="Demo Order Enquiry (No payment processed): "+summary;
      }
      var target=document.getElementById("contact");
      if(target)target.scrollIntoView({behavior:"smooth"});
    });
  });
  render();
}
if(document.readyState==="loading"){
  document.addEventListener("DOMContentLoaded",function(){initNavToggle();initFilterBars();initAnchors();initGallery();initCart();initAppPortals();initForms();});
}else{
  initNavToggle();initFilterBars();initAnchors();initGallery();initCart();initAppPortals();initForms();
}
function initAppPortals(){
  var portals=document.querySelectorAll("[data-cn-app-portal]");
  if(!portals.length)return;
  var baseOrigin=(window.__CN_APP_ORIGIN__||((window.location.origin&&window.location.origin!=="null")?window.location.origin:""));
  function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
  portals.forEach(function(portal){
    var slug=portal.getAttribute("data-cn-slug")||"";
    var catalogEntity=portal.getAttribute("data-cn-catalog-entity")||"items";
    var subEntity=portal.getAttribute("data-cn-sub-entity")||"requests";
    var actionLabel=portal.getAttribute("data-cn-action-label")||"Select";
    var supportsCoupons=portal.getAttribute("data-cn-coupons")==="1";
    var statuses=(portal.getAttribute("data-cn-statuses")||"Pending,Confirmed,Completed").split(",").filter(Boolean);
    var seedRaw=portal.getAttribute("data-cn-seed")||"[]";
    var catalogRows=[];
    try{catalogRows=JSON.parse(seedRaw);}catch(_e){catalogRows=[];}
    var subRows=[];
    var bag=[];
    var wishlist={};
    var gridEl=portal.querySelector("[data-cn-portal-grid]");
    var searchEl=portal.querySelector("[data-cn-portal-search]");
    var catsEl=portal.querySelector("[data-cn-portal-cats]");
    var userPane=portal.querySelector('[data-cn-role-pane="user"]');
    var adminPane=portal.querySelector('[data-cn-role-pane="admin"]');
    var roleBtns=Array.prototype.slice.call(portal.querySelectorAll("[data-cn-role-btn]"));
    var itemInput=portal.querySelector('input[name="itemTitle"]');
    var bagBox=portal.querySelector("[data-cn-portal-bag]");
    var bagSummary=portal.querySelector("[data-cn-portal-bag-summary]");
    var subtotalInput=portal.querySelector('input[name="subtotalAmount"]');
    var adminBody=portal.querySelector("[data-cn-admin-rows]");
    var statusBadge=portal.querySelector("[data-cn-runtime-status]");
    var activeCat="all";
    var searchQuery="";
    function parseNum(str){var m=String(str||"").replace(/,/g,"").match(/([0-9]+(?:\\.[0-9]+)?)/);return m?Number(m[1]):0;}
    function renderBag(){
      if(!bagBox)return;
      if(!bag.length){
        bagBox.style.display="none";
        if(subtotalInput)subtotalInput.value="";
        return;
      }
      bagBox.style.display="block";
      var sub=bag.reduce(function(acc,x){return acc+(parseNum(x.price)*x.qty);},0);
      if(subtotalInput)subtotalInput.value=String(sub.toFixed(2));
      if(bagSummary)bagSummary.textContent=bag.map(function(x){return x.qty+"x "+x.title;}).join(", ")+" (Subtotal: $"+sub.toFixed(2)+")";
      if(itemInput)itemInput.value=bag.map(function(x){return x.qty+"x "+x.title;}).join(", ");
    }
    function renderCatalog(){
      if(!gridEl)return;
      var filtered=catalogRows.filter(function(r){
        var cOk=activeCat==="all"||String(r.category||"").toLowerCase()===activeCat.toLowerCase();
        if(!cOk)return false;
        if(!searchQuery)return true;
        var hay=(String(r.title||"")+" "+String(r.category||"")+" "+String(r.description||"")+" "+String(r.meta||"")).toLowerCase();
        return hay.indexOf(searchQuery.toLowerCase())!==-1;
      });
      if(!filtered.length){
        gridEl.innerHTML="<div class='cn-card' style='grid-column:1/-1;text-align:center;color:var(--cn-muted);'>No matching records found. Try clearing your filter.</div>";
        return;
      }
      gridEl.innerHTML=filtered.map(function(r){
        var wKey=String(r.id||r.title||"");
        var isFav=Boolean(wishlist[wKey]);
        return "<article class='cn-skill-card'>"+
          "<div class='cn-item-meta'><span class='cn-item-badge'>"+esc(r.category||"General")+"</span>"+
          (r.price?"<span class='cn-item-price'>"+esc(r.price)+"</span>":"<span class='cn-badge-status'>"+esc(r.status||"Active")+"</span>")+"</div>"+
          "<h3 class='cn-skill-title' style='margin-top:8px;'>"+esc(r.title)+"</h3>"+
          (r.meta?"<p style='margin:4px 0 0;font-size:12px;color:var(--cn-primary);'>"+esc(r.meta)+"</p>":"")+
          "<p class='cn-skill-desc'>"+esc(r.description)+"</p>"+
          "<div style='margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;'>"+
          "<button type='button' class='cn-btn cn-btn-primary' style='padding:7px 14px;font-size:12px;' data-cn-pick-item='"+esc(r.title)+"' data-cn-pick-price='"+esc(r.price||"")+"'>"+esc(actionLabel)+"</button>"+
          (supportsCoupons?"<button type='button' class='cn-btn cn-btn-secondary' style='padding:7px 12px;font-size:12px;' data-cn-wish-item='"+esc(wKey)+"'>"+(isFav?"Saved":"Wishlist")+"</button>":"")+
          "</div></article>";
      }).join("");
      gridEl.querySelectorAll("[data-cn-pick-item]").forEach(function(btn){
        btn.addEventListener("click",function(){
          var t=btn.getAttribute("data-cn-pick-item")||"";
          var pr=btn.getAttribute("data-cn-pick-price")||"";
          if(supportsCoupons){
            var found=bag.find(function(x){return x.title===t;});
            if(found)found.qty+=1;else bag.push({title:t,price:pr,qty:1});
            renderBag();
            btn.textContent="Added";
            setTimeout(function(){btn.textContent=actionLabel;},900);
          }else if(itemInput){
            itemInput.value=t;
            var formEl=portal.querySelector("[data-cn-portal-form]");
            if(formEl)formEl.scrollIntoView({behavior:"smooth"});
          }
        });
      });
      gridEl.querySelectorAll("[data-cn-wish-item]").forEach(function(wBtn){
        wBtn.addEventListener("click",function(){
          var k=wBtn.getAttribute("data-cn-wish-item")||"";
          wishlist[k]=!wishlist[k];
          renderCatalog();
        });
      });
    }
    function renderAdminRows(){
      if(!adminBody)return;
      if(!subRows.length){
        adminBody.innerHTML="<tr><td colspan='5' style='text-align:center;color:var(--cn-muted);padding:18px;'>No user submissions yet. Submit a record in User View to inspect live database rows here.</td></tr>";
        return;
      }
      adminBody.innerHTML=subRows.map(function(row){
        var opts=statuses.map(function(st){return "<option value='"+esc(st)+"'"+(String(row.status)===st?" selected":"")+">"+esc(st)+"</option>";}).join("");
        return "<tr>"+
          "<td><strong>"+esc(row.name||row.title||"Guest")+"</strong><br/><span style='font-size:11px;color:var(--cn-muted);'>"+esc(row.email||"")+"</span></td>"+
          "<td>"+esc(row.itemTitle||"-")+(row.totalAmount?" <span class='cn-badge-status'>"+esc(row.totalAmount)+"</span>":"")+"</td>"+
          "<td><select class='cn-search-input' style='padding:5px 8px;min-width:120px;font-size:12px;' data-cn-status-id='"+esc(row.id)+"'>"+opts+"</select></td>"+
          "<td style='font-size:11px;color:var(--cn-muted);'>"+esc(String(row.createdAt||"").slice(0,10))+"</td>"+
          "<td><button type='button' class='cn-btn cn-btn-secondary' style='padding:5px 10px;font-size:11px;' data-cn-del-id='"+esc(row.id)+"'>Delete</button></td>"+
          "</tr>";
      }).join("");
      adminBody.querySelectorAll("[data-cn-status-id]").forEach(function(sel){
        sel.addEventListener("change",function(){
          var id=sel.getAttribute("data-cn-status-id");
          var nextStatus=sel.value;
          fetch(baseOrigin+"/api/app-runtime/"+encodeURIComponent(slug)+"/"+encodeURIComponent(subEntity)+"/"+encodeURIComponent(id),{
            method:"PATCH",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({status:nextStatus})
          }).then(function(){loadSubmissions();}).catch(function(){});
        });
      });
      adminBody.querySelectorAll("[data-cn-del-id]").forEach(function(btn){
        btn.addEventListener("click",function(){
          var id=btn.getAttribute("data-cn-del-id");
          fetch(baseOrigin+"/api/app-runtime/"+encodeURIComponent(slug)+"/"+encodeURIComponent(subEntity)+"/"+encodeURIComponent(id),{
            method:"DELETE"
          }).then(function(){loadSubmissions();}).catch(function(){});
        });
      });
    }
    function loadCatalog(){
      if(!slug)return;
      fetch(baseOrigin+"/api/app-runtime/"+encodeURIComponent(slug)+"/"+encodeURIComponent(catalogEntity),{cache:"no-store"})
        .then(function(r){return r.ok?r.json():null;})
        .then(function(d){
          if(d&&Array.isArray(d.records)&&d.records.length){
            catalogRows=d.records;
            if(statusBadge)statusBadge.textContent="Connected to CloudNest Firestore DB";
            renderCatalog();
          }
        }).catch(function(){});
    }
    function loadSubmissions(){
      if(!slug)return;
      fetch(baseOrigin+"/api/app-runtime/"+encodeURIComponent(slug)+"/"+encodeURIComponent(subEntity),{
        cache:"no-store",
        headers:{"x-cn-workspace-role":"admin"}
      }).then(function(r){return r.ok?r.json():null;})
        .then(function(d){
          if(d&&Array.isArray(d.records)){
            subRows=d.records;
            renderAdminRows();
          }
        }).catch(function(){});
    }
    if(searchEl){
      searchEl.addEventListener("input",function(){searchQuery=searchEl.value||"";renderCatalog();});
    }
    if(catsEl){
      catsEl.addEventListener("click",function(e){
        var b=e.target&&e.target.closest?e.target.closest("[data-cn-cat]"):null;
        if(!b)return;
        activeCat=b.getAttribute("data-cn-cat")||"all";
        catsEl.querySelectorAll("[data-cn-cat]").forEach(function(x){x.classList.toggle("is-active",x===b);});
        renderCatalog();
      });
    }
    roleBtns.forEach(function(btn){
      btn.addEventListener("click",function(){
        var targetRole=btn.getAttribute("data-cn-role-btn");
        roleBtns.forEach(function(b){b.classList.toggle("is-active",b===btn);});
        if(userPane)userPane.style.display=targetRole==="user"?"block":"none";
        if(adminPane)adminPane.style.display=targetRole==="admin"?"block":"none";
        if(targetRole==="admin")loadSubmissions();
      });
    });
    var userForm=portal.querySelector("[data-cn-portal-form]");
    var userMsg=portal.querySelector("[data-cn-portal-form-status]");
    if(userForm){
      userForm.addEventListener("submit",function(e){
        e.preventDefault();
        var fd=new FormData(userForm);
        var payload={
          name:String(fd.get("name")||"").trim(),
          email:String(fd.get("email")||"").trim(),
          itemTitle:String(fd.get("itemTitle")||"").trim()||catalogEntity,
          date:String(fd.get("date")||"").trim(),
          couponCode:String(fd.get("couponCode")||"").trim(),
          subtotalAmount:subtotalInput?Number(subtotalInput.value||0):0,
          notes:String(fd.get("notes")||"").trim()
        };
        if(userMsg){userMsg.style.display="block";userMsg.textContent="Saving to database...";userMsg.className="cn-form-status";}
        fetch(baseOrigin+"/api/app-runtime/"+encodeURIComponent(slug)+"/"+encodeURIComponent(subEntity),{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(payload)
        }).then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d};});})
          .then(function(res){
            if(!res.ok){
              if(userMsg){userMsg.textContent=(res.d&&res.d.error)||"Validation error.";userMsg.className="cn-form-status is-error";}
              return;
            }
            if(userMsg){userMsg.textContent="Saved cleanly to CloudNest DB (ID: "+((res.d&&res.d.record&&res.d.record.id)||"created")+").";userMsg.className="cn-form-status is-success";}
            bag=[];renderBag();userForm.reset();loadSubmissions();
          }).catch(function(){
            if(userMsg){userMsg.textContent="Deploy or save project to persist submissions live in CloudNest DB.";userMsg.className="cn-form-status is-error";}
          });
      });
    }
    var addCatForm=portal.querySelector("[data-cn-admin-add-form]");
    var addCatMsg=portal.querySelector("[data-cn-admin-add-status]");
    if(addCatForm){
      addCatForm.addEventListener("submit",function(e){
        e.preventDefault();
        var fd=new FormData(addCatForm);
        var payload={
          title:String(fd.get("title")||"").trim(),
          category:String(fd.get("category")||"General").trim(),
          price:String(fd.get("price")||"").trim(),
          description:String(fd.get("description")||"").trim()
        };
        fetch(baseOrigin+"/api/app-runtime/"+encodeURIComponent(slug)+"/"+encodeURIComponent(catalogEntity),{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(payload)
        }).then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d};});})
          .then(function(res){
            if(!res.ok){
              if(addCatMsg){addCatMsg.style.display="block";addCatMsg.textContent=(res.d&&res.d.error)||"Error saving item.";addCatMsg.className="cn-form-status is-error";}
              return;
            }
            if(addCatMsg){addCatMsg.style.display="block";addCatMsg.textContent="Catalog item saved to Firestore!";addCatMsg.className="cn-form-status is-success";}
            addCatForm.reset();loadCatalog();
          }).catch(function(){
            if(addCatMsg){addCatMsg.style.display="block";addCatMsg.textContent="Network unavailable in static preview.";addCatMsg.className="cn-form-status is-error";}
          });
      });
    }
    renderCatalog();
    loadCatalog();
    loadSubmissions();
  });
}
})();</script>`;
}

function buildStylesheet(theme: BuilderTheme): string {
  const primary = sanitizeColor(theme.primaryColor, '#E5142B');
  const accent = sanitizeColor(theme.accentColor, '#C20F23');
  const isLight = theme.mode === 'light';
  const bg = sanitizeColor(theme.backgroundColor, isLight ? '#F6F6F7' : '#0B0B0E');
  const surface = sanitizeColor(theme.surfaceColor, isLight ? '#FFFFFF' : '#101014');
  const text = sanitizeColor(theme.textColor, isLight ? '#111111' : '#FFFFFF');
  const muted = isLight ? '#555555' : '#888888';
  const border = isLight ? '#EEEEEE' : '#2A2A30';
  const radius =
    theme.borderRadius === 'md' ? '10px' : theme.borderRadius === 'xl' ? '14px' : '18px';
  const fontStack =
    theme.fontFamily === 'plus-jakarta'
      ? "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif"
      : theme.fontFamily === 'mono'
        ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
        : "'Inter', system-ui, -apple-system, sans-serif";

  return `:root {
  --cn-primary: ${primary};
  --cn-accent: ${accent};
  --cn-bg: ${bg};
  --cn-surface: ${surface};
  --cn-text: ${text};
  --cn-muted: ${muted};
  --cn-border: ${border};
  --cn-radius: ${radius};
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  font-family: ${fontStack};
  background-color: var(--cn-bg);
  background-image:
    radial-gradient(circle at 15% 10%, color-mix(in srgb, var(--cn-primary) 18%, transparent), transparent 42%),
    radial-gradient(circle at 85% 20%, color-mix(in srgb, var(--cn-accent) 16%, transparent), transparent 40%);
  color: var(--cn-text);
  line-height: 1.6;
}
a { color: inherit; text-decoration: none; }
img { max-width: 100%; display: block; }
.cn-container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 24px; }
.cn-pad-sm { padding: 28px 0; }
.cn-pad-md { padding: 56px 0; }
.cn-pad-lg { padding: 84px 0; }
.cn-align-left { text-align: left; }
.cn-align-center { text-align: center; }
.cn-align-right { text-align: right; }

.cn-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 11px 22px;
  border-radius: var(--cn-radius);
  font-size: 14px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  transition: transform 0.18s ease, filter 0.18s ease;
}
.cn-btn:hover { transform: translateY(-1px); filter: brightness(1.08); }
.cn-btn-primary {
  background: linear-gradient(135deg, var(--cn-primary), var(--cn-accent));
  color: #ffffff;
}
.cn-btn-secondary {
  background: var(--cn-surface);
  border-color: var(--cn-border);
  color: var(--cn-text);
}

.cn-navbar {
  position: sticky;
  top: 0;
  z-index: 40;
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--cn-border);
  background: color-mix(in srgb, var(--cn-bg) 80%, transparent);
}
.cn-nav-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  min-height: 68px;
  padding: 10px 0;
}
.cn-brand { font-weight: 800; font-size: 18px; letter-spacing: -0.02em; }
.cn-nav-toggle {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--cn-border);
  background: var(--cn-surface);
  color: var(--cn-text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.cn-nav-links { display: flex; flex-wrap: wrap; align-items: center; gap: 18px; font-size: 14px; color: var(--cn-muted); }
.cn-nav-links a:hover { color: var(--cn-text); }
@media (max-width: 767px) {
  .cn-nav-toggle { display: inline-flex; }
  .cn-nav-links { display: none; width: 100%; flex-direction: column; align-items: flex-start; gap: 12px; padding: 12px 0 6px; border-top: 1px solid var(--cn-border); }
  .cn-nav-links.is-open { display: flex; }
}

.cn-eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--cn-border);
  color: var(--cn-primary);
  margin-bottom: 14px;
}
.cn-h1 { font-size: clamp(32px, 5vw, 56px); font-weight: 800; line-height: 1.1; margin: 0 0 16px; letter-spacing: -0.03em; }
.cn-h2 { font-size: clamp(24px, 3.5vw, 36px); font-weight: 700; line-height: 1.2; margin: 0 0 12px; letter-spacing: -0.02em; }
.cn-sub { color: var(--cn-muted); max-width: 680px; margin: 0 auto 24px; font-size: 16px; }
.cn-align-left .cn-sub { margin-left: 0; }
.cn-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
.cn-align-left .cn-actions { justify-content: flex-start; }

.cn-grid-3 { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); margin-top: 28px; }
.cn-grid-2 { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); margin-top: 28px; }
.cn-skills-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); margin-top: 28px; }
.cn-card {
  background: var(--cn-surface);
  border: 1px solid var(--cn-border);
  border-radius: var(--cn-radius);
  padding: 24px;
  text-align: left;
}
.cn-skill-card {
  background: var(--cn-surface);
  border: 1px solid var(--cn-border);
  border-radius: 14px;
  padding: 18px 20px;
  text-align: left;
  transition: border-color 0.18s ease, transform 0.18s ease;
}
.cn-skill-card:hover {
  border-color: #E5142B;
  transform: translateY(-2px);
}
.cn-skill-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.cn-skill-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  flex-shrink: 0;
  background: rgba(229, 20, 43, 0.14);
  border: 1px solid rgba(229, 20, 43, 0.35);
  color: #E5142B;
}
.cn-skill-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--cn-text);
}
.cn-skill-desc {
  margin: 10px 0 0;
  color: var(--cn-muted);
  font-size: 13px;
}
.cn-filter-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 20px; }
.cn-filter-pill {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid var(--cn-border);
  background: var(--cn-surface);
  color: var(--cn-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;
}
.cn-filter-pill:hover { color: var(--cn-text); border-color: var(--cn-primary); }
.cn-filter-pill.is-active {
  background: linear-gradient(135deg, var(--cn-primary), var(--cn-accent));
  color: #ffffff;
  border-color: transparent;
}
.cn-filter-status { margin: 10px 0 0; font-size: 12px; color: var(--cn-muted); }
.cn-item-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.cn-item-badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: var(--cn-primary);
}
.cn-item-price { font-size: 14px; font-weight: 700; color: var(--cn-text); }
.cn-split { display: grid; gap: 28px; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); align-items: center; }
.cn-split-media img { width: 100%; max-height: 400px; object-fit: cover; border-radius: calc(var(--cn-radius) - 2px); border: 1px solid var(--cn-border); }
.cn-details-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); margin-top: 22px; }
.cn-detail-row { background: var(--cn-bg); border: 1px solid var(--cn-border); border-radius: calc(var(--cn-radius) - 6px); padding: 14px 16px; text-align: left; }
.cn-detail-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--cn-primary); margin-bottom: 4px; }
.cn-detail-value { font-size: 14px; color: var(--cn-text); }
.cn-sample-pill {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--cn-border);
  color: var(--cn-muted);
  margin-bottom: 10px;
}
.cn-footer-cols { display: grid; gap: 24px; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); margin-bottom: 24px; text-align: left; }
.cn-footer-col-title { margin: 0 0 10px; font-size: 13px; font-weight: 700; color: var(--cn-text); }
.cn-footer-col-links { display: grid; gap: 8px; font-size: 13px; color: var(--cn-muted); }
.cn-footer-col-links a:hover { color: var(--cn-text); }
.cn-card-featured { border-color: var(--cn-primary); box-shadow: 0 0 32px -12px var(--cn-primary); }
.cn-price { font-size: 36px; font-weight: 800; margin: 12px 0; }
.cn-gallery-img { width: 100%; height: 220px; object-fit: cover; border-radius: calc(var(--cn-radius) - 4px); margin-bottom: 12px; transition: transform 0.22s ease; }
.cn-gallery-trigger {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
  overflow: hidden;
  border-radius: calc(var(--cn-radius) - 4px);
  text-align: left;
}
.cn-gallery-trigger:hover .cn-gallery-img,
.cn-gallery-trigger:focus-visible .cn-gallery-img { transform: scale(1.03); }
.cn-gallery-trigger:focus-visible { outline: 2px solid var(--cn-primary); outline-offset: 2px; }
section[id], footer[id] { scroll-margin-top: 84px; }
.cn-form { max-width: 520px; margin: 24px auto 0; display: grid; gap: 12px; text-align: left; position: relative; }
.cn-form-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); }
.cn-field { display: grid; gap: 6px; }
.cn-label { font-size: 12px; font-weight: 600; color: var(--cn-muted); }
.cn-hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; opacity: 0; pointer-events: none; }
.cn-input {
  width: 100%;
  padding: 11px 14px;
  border-radius: calc(var(--cn-radius) - 4px);
  border: 1px solid var(--cn-border);
  background: var(--cn-bg);
  color: var(--cn-text);
  font: inherit;
}
.cn-input[aria-invalid="true"] { border-color: #ef4444; box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.25); }
.cn-btn:disabled { opacity: 0.65; cursor: not-allowed; transform: none; filter: none; }
.cn-form-feedback {
  padding: 11px 14px;
  border-radius: calc(var(--cn-radius) - 6px);
  font-size: 13px;
  line-height: 1.45;
  border: 1px solid var(--cn-border);
}
.cn-form-feedback[data-kind="error"] { background: rgba(239, 68, 68, 0.14); border-color: rgba(239, 68, 68, 0.45); color: #fca5a5; }
.cn-form-feedback[data-kind="success"] { background: rgba(16, 185, 129, 0.14); border-color: rgba(16, 185, 129, 0.45); color: #6ee7b7; }
.cn-form-feedback[data-kind="info"] { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.45); color: #fcd34d; }
.cn-cart-tray { margin-top: 24px; padding: 18px 20px; border-radius: var(--cn-radius); border: 1px solid var(--cn-border); background: var(--cn-surface); display: flex; flex-direction: column; gap: 12px; }
.cn-cart-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.cn-cart-list { display: flex; flex-direction: column; gap: 8px; }
.cn-cart-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; padding: 6px 10px; border-radius: 10px; background: color-mix(in srgb, var(--cn-bg) 70%, transparent); border: 1px solid var(--cn-border); }
.cn-cart-rm { background: transparent; border: none; color: #f87171; cursor: pointer; font-size: 12px; font-weight: 600; }
.cn-card-actions { margin-top: 12px; display: flex; align-items: center; justify-content: flex-start; }
body[data-theme="light"] .cn-form-feedback[data-kind="error"] { color: #b91c1c; }
body[data-theme="light"] .cn-form-feedback[data-kind="success"] { color: #047857; }
body[data-theme="light"] .cn-form-feedback[data-kind="info"] { color: #b45309; }
.cn-lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(5, 5, 8, 0.88);
  backdrop-filter: blur(8px);
}
.cn-lightbox.is-open { display: flex; }
.cn-lightbox-dialog { position: relative; max-width: 880px; width: 100%; background: var(--cn-surface); border: 1px solid var(--cn-border); border-radius: var(--cn-radius); padding: 16px; }
.cn-lightbox-img { width: 100%; max-height: 70vh; object-fit: contain; border-radius: calc(var(--cn-radius) - 6px); background: #000; }
.cn-lightbox-close {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 1px solid var(--cn-border);
  background: var(--cn-bg);
  color: var(--cn-text);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}
.cn-lightbox-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; }
.cn-lightbox-caption { font-size: 14px; font-weight: 600; color: var(--cn-text); }
.cn-lightbox-nav { display: flex; gap: 8px; }
.cn-footer { border-top: 1px solid var(--cn-border); padding: 32px 0; color: var(--cn-muted); font-size: 13px; }
.cn-footer-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.cn-portal-shell { background: var(--cn-surface); border: 1px solid var(--cn-border); border-radius: var(--cn-radius); padding: 24px; }
.cn-portal-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; border-bottom: 1px solid var(--cn-border); padding-bottom: 14px; }
.cn-role-tabs { display: inline-flex; gap: 6px; padding: 4px; border-radius: 999px; border: 1px solid var(--cn-border); background: var(--cn-bg); }
.cn-role-tab { padding: 6px 14px; border-radius: 999px; border: none; background: transparent; color: var(--cn-muted); font-size: 12px; font-weight: 700; cursor: pointer; }
.cn-role-tab.is-active { background: var(--cn-primary); color: #fff; }
.cn-search-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px; }
.cn-search-input { flex: 1; min-width: 200px; padding: 10px 14px; border-radius: 10px; border: 1px solid var(--cn-border); background: var(--cn-bg); color: var(--cn-text); font: inherit; font-size: 14px; }
.cn-portal-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr)); }
.cn-admin-table-wrap { overflow-x: auto; border: 1px solid var(--cn-border); border-radius: 12px; margin-top: 14px; }
.cn-admin-table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
.cn-admin-table th, .cn-admin-table td { padding: 10px 12px; border-bottom: 1px solid var(--cn-border); }
.cn-admin-table th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--cn-muted); background: var(--cn-bg); }
.cn-badge-status { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; background: rgba(229, 20, 43, 0.14); color: var(--cn-primary); border: 1px solid rgba(229, 20, 43, 0.3); }

@keyframes cnFadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes cnZoomIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
.cn-anim-fade-up { animation: cnFadeUp 0.5s ease both; }
.cn-anim-zoom-in { animation: cnZoomIn 0.45s ease both; }

@media (max-width: 640px) {
  .cn-container { padding: 0 16px; }
  .cn-pad-lg { padding: 56px 0; }
  .cn-pad-md { padding: 40px 0; }
  .cn-card { padding: 18px; }
}

@media (prefers-reduced-motion: reduce) {
  .cn-anim-fade-up, .cn-anim-zoom-in { animation: none; }
}
`;
}

function renderBlockHtml(block: BuilderBlock, relativePrefix = ''): string {
  const padClass = `cn-pad-${block.style.paddingY}`;
  const alignClass = `cn-align-${block.style.textAlign}`;
  const animClass =
    block.style.animation === 'fade-up'
      ? 'cn-anim-fade-up'
      : block.style.animation === 'zoom-in'
        ? 'cn-anim-zoom-in'
        : '';

  const inlineStyles: string[] = [];
  if (block.style.backgroundColor) {
    inlineStyles.push(`background:${sanitizeColor(block.style.backgroundColor, 'transparent')}`);
  }
  if (block.style.textColor) {
    inlineStyles.push(`color:${sanitizeColor(block.style.textColor, 'inherit')}`);
  }
  const styleAttr = inlineStyles.length > 0 ? ` style="${inlineStyles.join(';')}"` : '';

  const p = block.props;

  switch (block.type) {
    case 'navbar': {
      const links = asArray<{ label?: string; href?: string }>(p.links);
      const brandText =
        typeof p.brand === 'string' && p.brand.length > 0
          ? p.brand
          : typeof p.brandName === 'string' && p.brandName.length > 0
            ? p.brandName
            : 'CloudNest Site';
      return `<header id="top" class="cn-navbar"${styleAttr}>
  <div class="cn-container cn-nav-inner">
    <a class="cn-brand" href="${relativePrefix}index.html">${escapeHtml(brandText)}</a>
    <button type="button" class="cn-nav-toggle" aria-expanded="false" aria-label="Toggle navigation menu">Menu</button>
    <nav class="cn-nav-links" data-cn-nav-links="1">
      ${links.map((l) => `<a href="${escapeHtml(sanitizeHref(l.href))}">${escapeHtml(asString(l.label, 'Link'))}</a>`).join('\n      ')}
      ${asString(p.ctaLabel) ? `<a class="cn-btn cn-btn-primary" href="${escapeHtml(sanitizeHref(p.ctaHref))}">${escapeHtml(asString(p.ctaLabel))}</a>` : ''}
    </nav>
  </div>
</header>`;
    }

    case 'hero': {
      const img = sanitizeHref(p.imageUrl, '');
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    ${asString(p.eyebrow) ? `<span class="cn-eyebrow">${escapeHtml(asString(p.eyebrow))}</span>` : ''}
    <h1 class="cn-h1">${escapeHtml(asString(p.headline, 'Hero Headline'))}</h1>
    <p class="cn-sub">${escapeHtml(asString(p.subtext))}</p>
    <div class="cn-actions">
      ${asString(p.primaryLabel) ? `<a class="cn-btn cn-btn-primary" href="${escapeHtml(sanitizeHref(p.primaryHref))}">${escapeHtml(asString(p.primaryLabel))}</a>` : ''}
      ${asString(p.secondaryLabel) ? `<a class="cn-btn cn-btn-secondary" href="${escapeHtml(sanitizeHref(p.secondaryHref))}">${escapeHtml(asString(p.secondaryLabel))}</a>` : ''}
    </div>
    ${img ? `<div style="margin-top:32px"><img src="${escapeHtml(img)}" alt="Hero visual" style="margin:0 auto;border-radius:var(--cn-radius);max-height:420px;object-fit:cover;" /></div>` : ''}
  </div>
</section>`;
    }

    case 'features': {
      const items = normalizeFeatureItems(p.items);
      const heading = asString(p.heading, 'Technical Skills');
      const subheading = asString(p.subheading);
      const sectionId =
        asString(p.sectionId, 'features').replace(/[^a-zA-Z0-9_-]/g, '') || 'features';
      const categories = Array.from(
        new Set(
          items.map((item) => item.category).filter((c): c is string => Boolean(c && c.trim())),
        ),
      );
      const hasCategories = categories.length >= 2;
      return `<section id="${escapeHtml(sectionId)}" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    ${asString(p.eyebrow) ? `<span class="cn-eyebrow">${escapeHtml(asString(p.eyebrow))}</span>` : ''}
    <h2 class="cn-h2">${escapeHtml(heading)}</h2>
    ${subheading ? `<p class="cn-sub">${escapeHtml(subheading)}</p>` : ''}
    ${
      hasCategories
        ? `<div class="cn-filter-bar" data-cn-filter-bar="1" role="toolbar" aria-label="Filter ${escapeHtml(heading)}">
      <button type="button" class="cn-filter-pill is-active" data-cn-filter-value="all" aria-pressed="true">All (${items.length})</button>
      ${categories
        .map((cat) => {
          const count = items.filter((item) => item.category === cat).length;
          return `<button type="button" class="cn-filter-pill" data-cn-filter-value="${escapeHtml(cat)}" aria-pressed="false">${escapeHtml(cat)} (${count})</button>`;
        })
        .join('\n      ')}
    </div>
    <p class="cn-filter-status" data-cn-filter-status="1" aria-live="polite">Showing all ${items.length} items</p>`
        : ''
    }
    <div class="cn-skills-grid">
      ${items
        .map((item) => {
          const iconSvg = renderSkillIconSvg(item.icon);
          const metaBadge = item.badge || item.category;
          const cardAttr = hasCategories
            ? ` data-cn-filter-cat-item="${escapeHtml(item.category ?? '')}"`
            : '';
          return `<article class="cn-skill-card"${cardAttr}>
        ${
          metaBadge || item.price
            ? `<div class="cn-item-meta">${metaBadge ? `<span class="cn-item-badge">${escapeHtml(metaBadge)}</span>` : '<span></span>'}${item.price ? `<span class="cn-item-price">${escapeHtml(item.price)}</span>` : ''}</div>`
            : ''
        }
        <div class="cn-skill-head">
          ${iconSvg ? `<span class="cn-skill-icon">${iconSvg}</span>` : ''}
          <h3 class="cn-skill-title">${escapeHtml(item.title || 'Skill')}</h3>
        </div>
        ${item.description ? `<p class="cn-skill-desc">${escapeHtml(item.description)}</p>` : ''}
        ${
          p.enableCart
            ? `<div class="cn-card-actions"><button type="button" class="cn-btn cn-btn-secondary" style="padding:7px 14px;font-size:12px;" data-cn-add-cart="1" data-cn-title="${escapeHtml(item.title || 'Item')}" data-cn-price="${escapeHtml(item.price || '')}">Add to Bag (Demo)</button></div>`
            : ''
        }
      </article>`;
        })
        .join('\n      ')}
    </div>
    ${
      p.enableCart
        ? `<div class="cn-cart-tray" data-cn-cart-tray="1">
      <div class="cn-cart-head">
        <div>
          <strong style="font-size:15px;">Demo Shopping Bag (<span data-cn-cart-count="1">0</span>)</strong>
          <p style="margin:2px 0 0;font-size:12px;color:var(--cn-muted);">Demo Storefront — No live payment processed; prepares an order enquiry for review.</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:14px;font-weight:700;" data-cn-cart-total="1">$0.00</span>
          <button type="button" class="cn-btn cn-btn-secondary" style="padding:7px 12px;font-size:12px;" data-cn-cart-clear="1">Clear</button>
          <button type="button" class="cn-btn cn-btn-primary" style="padding:7px 14px;font-size:12px;" data-cn-cart-checkout="1" disabled>Send Order Enquiry</button>
        </div>
      </div>
      <div class="cn-cart-list" data-cn-cart-items="1"></div>
    </div>`
        : ''
    }
  </div>
</section>`;
    }

    case 'pricing': {
      const tiers = asArray<{
        name?: string;
        price?: string;
        description?: string;
        ctaLabel?: string;
        featured?: boolean;
      }>(p.tiers);
      return `<section id="pricing" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Pricing'))}</h2>
    <p class="cn-sub">${escapeHtml(asString(p.subheading))}</p>
    <div class="cn-grid-3">
      ${tiers
        .map(
          (tier) => `<article class="cn-card ${tier.featured ? 'cn-card-featured' : ''}">
        <h3 style="margin:0;font-size:18px;">${escapeHtml(asString(tier.name, 'Plan'))}</h3>
        <p class="cn-price">${escapeHtml(asString(tier.price, '$0'))}</p>
        <p style="margin:0 0 18px;color:var(--cn-muted);font-size:14px;">${escapeHtml(asString(tier.description))}</p>
        <a class="cn-btn ${tier.featured ? 'cn-btn-primary' : 'cn-btn-secondary'}" style="width:100%;" href="#contact" data-cn-plan="${escapeHtml(`${asString(tier.name, 'Plan')} (${asString(tier.price, '$0')})`)}">${escapeHtml(asString(tier.ctaLabel, 'Choose Plan'))}</a>
      </article>`,
        )
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'gallery': {
      const items = asArray<{ caption?: string; imageUrl?: string }>(p.items);
      return `<section id="gallery" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Gallery'))}</h2>
    <div class="cn-grid-3">
      ${items
        .map((item) => {
          const src = sanitizeHref(item.imageUrl, '');
          const caption = asString(item.caption, 'Gallery item');
          return `<figure class="cn-card" style="margin:0;">
        ${src ? `<button type="button" class="cn-gallery-trigger" data-cn-lightbox="1" data-cn-src="${escapeHtml(src)}" data-cn-caption="${escapeHtml(caption)}" aria-label="View ${escapeHtml(caption)}"><img class="cn-gallery-img" src="${escapeHtml(src)}" alt="${escapeHtml(caption)}" loading="lazy" /></button>` : ''}
        <figcaption style="font-size:14px;font-weight:500;">${escapeHtml(asString(item.caption))}</figcaption>
      </figure>`;
        })
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'testimonials': {
      const items = asArray<{
        quote?: string;
        author?: string;
        role?: string;
        isSample?: boolean;
      }>(p.items);
      const sampleNotice = asString(p.sampleNotice);
      return `<section id="testimonials" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Testimonials'))}</h2>
    ${sampleNotice ? `<p class="cn-sub">${escapeHtml(sampleNotice)}</p>` : ''}
    <div class="cn-grid-2">
      ${items
        .map(
          (item) => `<blockquote class="cn-card" style="margin:0;">
        ${item.isSample ? '<span class="cn-sample-pill">Sample Placeholder</span>' : ''}
        <p style="margin:0 0 14px;font-size:15px;">&ldquo;${escapeHtml(asString(item.quote))}&rdquo;</p>
        <footer style="font-size:13px;color:var(--cn-muted);"><strong style="color:var(--cn-text);">${escapeHtml(asString(item.author))}</strong> &bull; ${escapeHtml(asString(item.role))}</footer>
      </blockquote>`,
        )
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'contact': {
      const isBooking = isReservationFormConfig(p);
      const recipientEmail = asString(p.recipientEmail, 'hello@example.com');
      const formType = isBooking ? 'reservation' : 'contact';
      return `<section id="contact" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <div class="cn-card" style="max-width:640px;margin:0 auto;">
      <h2 class="cn-h2" style="text-align:center;">${escapeHtml(asString(p.heading, 'Contact Us'))}</h2>
      <p class="cn-sub" style="text-align:center;">${escapeHtml(asString(p.subtext))}</p>
      <form class="cn-form" data-cn-form="1" data-cn-form-type="${formType}" data-cn-recipient="${escapeHtml(recipientEmail)}" novalidate>
        <input class="cn-hp" type="text" name="_cn_hp_trap" value="" tabindex="-1" autocomplete="new-password" aria-hidden="true" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" />
        <div class="cn-field">
          <label class="cn-label" for="cn-name-${escapeHtml(block.id)}">Full name</label>
          <input id="cn-name-${escapeHtml(block.id)}" class="cn-input" type="text" name="name" placeholder="Your name" minlength="2" maxlength="120" required />
        </div>
        <div class="cn-field">
          <label class="cn-label" for="cn-email-${escapeHtml(block.id)}">Email address</label>
          <input id="cn-email-${escapeHtml(block.id)}" class="cn-input" type="email" name="email" placeholder="you@example.com" maxlength="180" required />
        </div>
        ${
          isBooking
            ? `<div class="cn-form-grid">
          <div class="cn-field">
            <label class="cn-label" for="cn-date-${escapeHtml(block.id)}">Preferred date</label>
            <input id="cn-date-${escapeHtml(block.id)}" class="cn-input" type="date" name="reservationDate" required />
          </div>
          <div class="cn-field">
            <label class="cn-label" for="cn-guests-${escapeHtml(block.id)}">Party size (guests)</label>
            <input id="cn-guests-${escapeHtml(block.id)}" class="cn-input" type="number" name="guests" min="1" max="20" value="2" required />
          </div>
        </div>`
            : ''
        }
        <div class="cn-field">
          <label class="cn-label" for="cn-msg-${escapeHtml(block.id)}">${isBooking ? 'Dietary notes or special requests (optional)' : 'Message'}</label>
          <textarea id="cn-msg-${escapeHtml(block.id)}" class="cn-input" name="message" rows="3" placeholder="${isBooking ? 'Dietary notes, seating preference, or occasion...' : 'How can we help?'}" ${isBooking ? '' : 'minlength="5" required'}></textarea>
        </div>
        <div class="cn-form-feedback" role="status" aria-live="polite" hidden></div>
        <button class="cn-btn cn-btn-primary" type="submit">${escapeHtml(asString(p.buttonLabel, isBooking ? 'Request Table' : 'Send Message'))}</button>
      </form>
    </div>
  </div>
</section>`;
    }

    case 'footer': {
      const links = asArray<{ label?: string; href?: string }>(p.links);
      const columns = asArray<{
        title?: string;
        links?: Array<{ label?: string; href?: string }>;
      }>(p.columns);
      const tagline = asString(p.tagline);
      const sampleNotice = asString(p.sampleNotice);
      return `<footer class="cn-footer"${styleAttr}>
  <div class="cn-container">
    ${
      columns.length > 0
        ? `<div class="cn-footer-cols">
      <div>
        <p class="cn-brand" style="margin:0 0 8px;color:var(--cn-text);">${escapeHtml(asString(p.brand, 'CloudNest Site'))}</p>
        ${tagline ? `<p style="margin:0;max-width:280px;line-height:1.55;">${escapeHtml(tagline)}</p>` : ''}
        ${sampleNotice ? `<p style="margin:10px 0 0;font-size:11px;opacity:0.85;">${escapeHtml(sampleNotice)}</p>` : ''}
      </div>
      ${columns
        .map(
          (col) => `<div>
        <h3 class="cn-footer-col-title">${escapeHtml(asString(col.title, 'Links'))}</h3>
        <div class="cn-footer-col-links">
          ${asArray<{ label?: string; href?: string }>(col.links)
            .map(
              (l) =>
                `<a href="${escapeHtml(sanitizeHref(l.href))}">${escapeHtml(asString(l.label, 'Link'))}</a>`,
            )
            .join('\n          ')}
        </div>
      </div>`,
        )
        .join('\n      ')}
    </div>`
        : ''
    }
    <div class="cn-footer-inner"${columns.length > 0 ? ' style="padding-top:18px;border-top:1px solid var(--cn-border);"' : ''}>
      <span>${escapeHtml(asString(p.copyright, 'Built with CloudNest'))}</span>
      <div style="display:flex;flex-wrap:wrap;gap:16px;">
        ${links.map((l) => `<a href="${escapeHtml(sanitizeHref(l.href))}">${escapeHtml(asString(l.label, 'Link'))}</a>`).join('\n        ')}
        ${columns.length > 0 ? '<a href="#top">Back to top</a>' : ''}
      </div>
    </div>
  </div>
</footer>`;
    }

    case 'text':
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    ${asString(p.heading) ? `<h2 class="cn-h2">${escapeHtml(asString(p.heading))}</h2>` : ''}
    <p style="color:var(--cn-muted);margin:0;">${escapeHtml(asString(p.body))}</p>
  </div>
</section>`;

    case 'image': {
      const src = sanitizeHref(p.imageUrl, '');
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <figure style="margin:0;">
      ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(asString(p.alt, 'Image'))}" style="margin:0 auto;border-radius:var(--cn-radius);max-height:480px;object-fit:cover;" />` : ''}
      ${asString(p.caption) ? `<figcaption style="margin-top:10px;font-size:13px;color:var(--cn-muted);">${escapeHtml(asString(p.caption))}</figcaption>` : ''}
    </figure>
  </div>
</section>`;
    }

    case 'button':
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <a class="cn-btn ${asString(p.variant) === 'secondary' ? 'cn-btn-secondary' : 'cn-btn-primary'}" href="${escapeHtml(sanitizeHref(p.href))}">${escapeHtml(asString(p.label, 'Click here'))}</a>
  </div>
</section>`;

    case 'app_portal': {
      const slug = asString(p.slug);
      const catalogEntity = asString(p.catalogEntity, 'items');
      const catalogLabel = asString(p.catalogLabel, 'Catalog');
      const subEntity = asString(p.submissionEntity, 'requests');
      const subLabel = asString(p.submissionLabel, 'Submissions');
      const actionLabel = asString(p.actionButtonLabel, 'Select');
      const formHeading = asString(p.submissionFormHeading, 'Submit Request');
      const statuses = asArray<string>(p.workflowStatuses);
      const supportsCoupons = Boolean(p.supportsCoupons);
      const seedCatalog = asArray<{
        id?: string;
        title?: string;
        category?: string;
        price?: string;
        meta?: string;
        description?: string;
        status?: string;
      }>(p.seedCatalog);
      const initialMode = asString(p.initialMode, 'user') === 'admin' ? 'admin' : 'user';
      const categories = Array.from(
        new Set(seedCatalog.map((item) => asString(item.category).trim()).filter(Boolean)),
      );
      const serializedSeed = escapeHtml(JSON.stringify(seedCatalog));

      return `<section id="portal" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <div class="cn-portal-shell" data-cn-app-portal="1" data-cn-slug="${escapeHtml(slug)}" data-cn-catalog-entity="${escapeHtml(catalogEntity)}" data-cn-sub-entity="${escapeHtml(subEntity)}" data-cn-action-label="${escapeHtml(actionLabel)}" data-cn-statuses="${escapeHtml(statuses.join(','))}" data-cn-coupons="${supportsCoupons ? '1' : '0'}" data-cn-seed="${serializedSeed}">
      <div class="cn-portal-topbar">
        <div>
          <span class="cn-eyebrow" style="margin-bottom:6px;">${escapeHtml(catalogLabel)} &amp; Workflows</span>
          <h2 class="cn-h2" style="margin:0;">${escapeHtml(asString(p.title, 'Connected Application Portal'))}</h2>
          <span data-cn-runtime-status="1" style="font-size:12px;color:var(--cn-muted);">Seeded Runtime Ready &bull; API: <code>/api/app-runtime/${escapeHtml(slug || 'app')}/${escapeHtml(catalogEntity)}</code></span>
        </div>
        <div class="cn-role-tabs" role="tablist" aria-label="Workspace role view">
          <button type="button" class="cn-role-tab ${initialMode === 'user' ? 'is-active' : ''}" data-cn-role-btn="user">User Portal</button>
          <button type="button" class="cn-role-tab ${initialMode === 'admin' ? 'is-active' : ''}" data-cn-role-btn="admin">Staff / Admin Panel</button>
        </div>
      </div>

      <div data-cn-role-pane="user" style="display:${initialMode === 'user' ? 'block' : 'none'};">
        <div class="cn-search-row">
          <input type="search" class="cn-search-input" data-cn-portal-search="1" placeholder="Search ${escapeHtml(catalogLabel.toLowerCase())} by keyword, category, or description..." aria-label="Search ${escapeHtml(catalogLabel)}" />
        </div>
        ${
          categories.length > 0
            ? `<div class="cn-filter-bar" data-cn-portal-cats="1" style="margin-top:0;margin-bottom:18px;">
          <button type="button" class="cn-filter-pill is-active" data-cn-cat="all">All (${seedCatalog.length})</button>
          ${categories.map((c) => `<button type="button" class="cn-filter-pill" data-cn-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('\n          ')}
        </div>`
            : ''
        }
        <div class="cn-portal-grid" data-cn-portal-grid="1"></div>

        <div id="portal-form" style="margin-top:28px;border-top:1px solid var(--cn-border);padding-top:24px;">
          <h3 class="cn-h2" style="font-size:22px;">${escapeHtml(formHeading)}</h3>
          <div data-cn-portal-bag="1" style="display:none;margin-bottom:14px;padding:12px 14px;border-radius:10px;border:1px solid rgba(229,20,43,0.4);background:rgba(229,20,43,0.1);font-size:13px;">
            <strong>Selected Cart Items:</strong> <span data-cn-portal-bag-summary="1"></span>
          </div>
          <form class="cn-form" data-cn-portal-form="1" style="margin-top:14px;">
            <input type="hidden" name="subtotalAmount" value="" />
            <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));">
              <div><label for="cn-p-name">Full Name</label><input id="cn-p-name" name="name" required placeholder="Alex Morgan" /></div>
              <div><label for="cn-p-email">Email Address</label><input id="cn-p-email" name="email" type="email" required placeholder="alex@example.com" /></div>
            </div>
            <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));">
              <div><label for="cn-p-item">Selected ${escapeHtml(catalogLabel)} Item</label><input id="cn-p-item" name="itemTitle" required placeholder="Pick an item above or type here..." /></div>
              <div><label for="cn-p-date">Preferred Date (Optional)</label><input id="cn-p-date" name="date" type="date" /></div>
              ${supportsCoupons ? `<div><label for="cn-p-coupon">Promo Coupon (Try SAVE10)</label><input id="cn-p-coupon" name="couponCode" placeholder="SAVE10" /></div>` : ''}
            </div>
            <div><label for="cn-p-notes">Additional Notes</label><textarea id="cn-p-notes" name="notes" rows="2" placeholder="Special preferences or details..."></textarea></div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="cn-btn cn-btn-primary">${escapeHtml(formHeading)}</button>
            </div>
            <div class="cn-form-status" data-cn-portal-form-status="1" role="status" aria-live="polite"></div>
          </form>
        </div>
      </div>

      <div data-cn-role-pane="admin" style="display:${initialMode === 'admin' ? 'block' : 'none'};">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
          <div>
            <h3 class="cn-h2" style="font-size:20px;margin:0;">${escapeHtml(subLabel)} Management</h3>
            <p style="margin:4px 0 0;font-size:12px;color:var(--cn-muted);">Update workflow statuses, remove records, or publish new ${escapeHtml(catalogLabel.toLowerCase())} entries.</p>
          </div>
          <span class="cn-badge-status">Admin Operations Console</span>
        </div>

        <div class="cn-admin-table-wrap">
          <table class="cn-admin-table">
            <thead>
              <tr><th>Requester</th><th>Selection</th><th>Workflow Status</th><th>Date</th><th>Actions</th></tr>
            </thead>
            <tbody data-cn-admin-rows="1"></tbody>
          </table>
        </div>

        <form class="cn-form" data-cn-admin-add-form="1" style="margin-top:22px;border-top:1px solid var(--cn-border);padding-top:18px;">
          <h4 style="margin:0;font-size:15px;">Add New ${escapeHtml(catalogLabel)} Record</h4>
          <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));">
            <input name="title" required placeholder="Title / Name" />
            <input name="category" placeholder="Category" />
            <input name="price" placeholder="Price / Availability" />
          </div>
          <textarea name="description" rows="2" required placeholder="Short description..."></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="cn-btn cn-btn-primary">Create ${escapeHtml(catalogLabel)} Entry</button>
          </div>
          <div class="cn-form-status" data-cn-admin-add-status="1" role="status" aria-live="polite"></div>
        </form>
      </div>
    </div>
  </div>
</section>`;
    }

    case 'section':
    default: {
      const sectionId = asString(p.sectionId).replace(/[^a-zA-Z0-9_-]/g, '');
      const img = sanitizeHref(p.imageUrl, '');
      const imgAlt = asString(p.imageAlt, asString(p.heading, 'Section visual'));
      const cards = asArray<{
        title?: string;
        subtitle?: string;
        badge?: string;
        description?: string;
        meta?: string;
      }>(p.cards);
      const details = asArray<{ label?: string; value?: string }>(p.details);
      const ctaLabel = asString(p.ctaLabel);
      const ctaHref = sanitizeHref(p.ctaHref, '#contact');

      return `<section${sectionId ? ` id="${escapeHtml(sectionId)}"` : ''} class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <div class="cn-card">
      ${
        img
          ? `<div class="cn-split">
        <div>
          ${asString(p.eyebrow) ? `<span class="cn-eyebrow">${escapeHtml(asString(p.eyebrow))}</span>` : ''}
          <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Section'))}</h2>
          <p style="margin:0;color:var(--cn-muted);white-space:pre-line;">${escapeHtml(asString(p.body))}</p>
          ${ctaLabel ? `<div style="margin-top:20px;"><a class="cn-btn cn-btn-primary" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel)}</a></div>` : ''}
        </div>
        <div class="cn-split-media"><img src="${escapeHtml(img)}" alt="${escapeHtml(imgAlt)}" loading="lazy" /></div>
      </div>`
          : `<div>
        ${asString(p.eyebrow) ? `<span class="cn-eyebrow">${escapeHtml(asString(p.eyebrow))}</span>` : ''}
        <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Section'))}</h2>
        ${asString(p.body) ? `<p style="margin:0;color:var(--cn-muted);white-space:pre-line;">${escapeHtml(asString(p.body))}</p>` : ''}
        ${ctaLabel ? `<div style="margin-top:18px;"><a class="cn-btn cn-btn-primary" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel)}</a></div>` : ''}
      </div>`
      }
      ${
        cards.length > 0
          ? `<div class="cn-grid-3" style="margin-top:24px;">
        ${cards
          .map(
            (card) => `<article class="cn-detail-row" style="padding:18px;">
          ${card.badge || card.meta ? `<div class="cn-item-meta">${card.badge ? `<span class="cn-item-badge">${escapeHtml(card.badge)}</span>` : '<span></span>'}${card.meta ? `<span class="cn-item-price">${escapeHtml(card.meta)}</span>` : ''}</div>` : ''}
          <h3 class="cn-skill-title">${escapeHtml(asString(card.title, 'Highlight'))}</h3>
          ${card.subtitle ? `<p style="margin:4px 0 0;font-size:12px;color:var(--cn-primary);">${escapeHtml(card.subtitle)}</p>` : ''}
          ${card.description ? `<p class="cn-skill-desc">${escapeHtml(card.description)}</p>` : ''}
        </article>`,
          )
          .join('\n        ')}
      </div>`
          : ''
      }
      ${
        details.length > 0
          ? `<div class="cn-details-grid">
        ${details
          .map(
            (d) => `<div class="cn-detail-row">
          <div class="cn-detail-label">${escapeHtml(asString(d.label, 'Detail'))}</div>
          <div class="cn-detail-value">${escapeHtml(asString(d.value))}</div>
        </div>`,
          )
          .join('\n        ')}
      </div>`
          : ''
      }
    </div>
  </div>
</section>`;
    }
  }
}

function renderPageHtml(page: BuilderPage, doc: BuilderDocument): string {
  const title = page.seo.title.trim() || page.name;
  const description = page.seo.description.trim();
  const ogImage = sanitizeHref(page.seo.ogImageUrl, '');

  const pageSegments = page.path.split('/').filter(Boolean);
  const relativePrefix = '../'.repeat(Math.max(0, pageSegments.length - 1));
  const bodyContent = page.blocks.map((block) => renderBlockHtml(block, relativePrefix)).join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    ${description ? `<meta name="description" content="${escapeHtml(description)}" />` : ''}
    <meta property="og:title" content="${escapeHtml(title)}" />
    ${description ? `<meta property="og:description" content="${escapeHtml(description)}" />` : ''}
    ${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : ''}
    <link rel="stylesheet" href="${relativePrefix}styles.css" />
  </head>
  <body data-theme="${doc.theme.mode}">
    <main>
${bodyContent}
    </main>
    ${renderSiteRuntimeScript()}
  </body>
</html>
`;
}

/** Compiles a single BuilderPage with inlined stylesheet for interactive in-browser preview. */
export function compileBuilderPreviewHtml(
  doc: BuilderDocument,
  pageId?: string,
  appOrigin?: string,
): string {
  const page = (pageId ? doc.pages.find((p) => p.id === pageId) : undefined) ?? doc.pages[0];
  if (!page) {
    return '<!doctype html><html><body><p>Empty project document.</p></body></html>';
  }
  let html = renderPageHtml(page, doc);
  const css = buildStylesheet(doc.theme);
  html = html.replace(
    /<link rel="stylesheet" href="[^"]*styles\.css" \/>/,
    `<style>\n${css}\n</style>`,
  );
  if (appOrigin) {
    html = html.replace(
      '</head>',
      `<script>window.__CN_APP_ORIGIN__=${JSON.stringify(appOrigin)};</script>\n  </head>`,
    );
  }
  return html;
}

/** Compiles a multi-page BuilderDocument into clean, semantic static HTML and CSS files. */
export function compileBuilderToFiles(doc: BuilderDocument): CompiledBuilderFile[] {
  const files: CompiledBuilderFile[] = [
    {
      relativePath: 'styles.css',
      content: buildStylesheet(doc.theme),
    },
  ];

  for (const page of doc.pages) {
    files.push({
      relativePath: pagePathToFilePath(page.path),
      content: renderPageHtml(page, doc),
    });
  }

  return files;
}
