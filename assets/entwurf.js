(()=>{
const menu=document.querySelector('.software-nav')
const burger=document.getElementById('burger')
const nav=document.getElementById('navLinks')
if(burger && nav){
  function setOpen(open){
    nav.classList.toggle('open',open)
    burger.setAttribute('aria-expanded',String(open))
    if(!open && menu)menu.open=false
  }
  burger.addEventListener('click',()=>setOpen(!nav.classList.contains('open')))
  document.addEventListener('click',e=>{
    if(burger.contains(e.target))return
    if(!nav.contains(e.target)||e.target.closest('a'))setOpen(false)
  })
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return
    if(nav.classList.contains('open')){
      setOpen(false)
      burger.focus({preventScroll:true})
    }else if(menu?.open){
      menu.open=false
      menu.querySelector('summary').focus({preventScroll:true})
    }
  })
  window.addEventListener('scroll',()=>{
    if(nav.classList.contains('open')||menu?.open)setOpen(false)
  },{passive:true})
  matchMedia('(max-width:1199px)').addEventListener('change',()=>setOpen(false))
}
const tabs=document.querySelectorAll('.switch button')
tabs.forEach((button,index)=>button.onclick=()=>{
 tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
 document.querySelectorAll('.demo .demo-step').forEach((el,i)=>el.hidden=i!==index)
})
function expand(){const target=document.querySelector('details#agenten');if(target&&location.hash==='#agenten')target.open=true}
expand()
addEventListener('hashchange',expand)
const form=document.querySelector('#request')
if(!form)return
const fields=form.elements,en=document.documentElement.lang.startsWith('en')
for(const input of [fields.person,fields.email]){
  input.addEventListener('input',()=>input.setCustomValidity(''))
  input.addEventListener('invalid',()=>{
    input.setCustomValidity('')
    if(input.validity.valueMissing){
      input.setCustomValidity(input===fields.person
        ? (en?'Please enter your name.':'Bitte geben Sie Ihren Namen ein.')
        : (en?'Please enter your email address.':'Bitte geben Sie Ihre E-Mail-Adresse ein.'))
    }else if(input.validity.typeMismatch){
      input.setCustomValidity(en?'Please enter a valid email address.':'Bitte geben Sie eine gültige E-Mail-Adresse ein.')
    }
  })
}
document.querySelectorAll('[data-topic]').forEach(a=>a.onclick=()=>{fields.topic.value=a.dataset.topic})
form.onsubmit=e=>{
 e.preventDefault()
 const subject=fields.topic.value+' · Mlivo AI'
 const body=[fields.person.value,fields.email.value,fields.topic.value,'',fields.note.value].join('\n')
 form.querySelector('output').textContent=(en?'No email app? Copy the text below and send it to kontakt@mlivo-ai.at.':'Keine E-Mail-App geöffnet? Kopieren Sie den Text und senden Sie ihn an kontakt@mlivo-ai.at.')+'\n\n'+body
 location.href='mailto:kontakt@mlivo-ai.at?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
}
})()
