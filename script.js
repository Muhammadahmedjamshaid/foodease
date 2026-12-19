// FoodEase. Public browser key only; permissions and prices are enforced by setup.sql.
const PROJECT_URL = "https://nvvmofupyeblnkdvhxfu.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_dME_vF2hGnOodnpRitSbwQ_7uLtjqo1";
const db = window.supabase?.createClient(PROJECT_URL, PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => 'Rs. ' + Number(n || 0).toLocaleString('en-PK', {maximumFractionDigits:2});
const titleCase = s => String(s || '').replaceAll('_',' ').replace(/\b\w/g, c=>c.toUpperCase());
function load(key, fallback){try{return JSON.parse(localStorage.getItem('fe_v2_'+key)) ?? fallback}catch{return fallback}}
function save(key, value){try{localStorage.setItem('fe_v2_'+key,JSON.stringify(value))}catch{}}
const restaurantSeed = [
 {id:1,name:'Pizza Palace',description:'Italian-style pizzas',is_open:true,owner_id:'restaurant',image_url:'assets/palace.jpg'},
 {id:2,name:'Burger House',description:'Burgers, wings & fries',is_open:true,owner_id:'restaurant',image_url:'assets/burger.jpg'},
 {id:3,name:'Fresh Bites',description:'Desserts & fresh drinks',is_open:true,owner_id:'restaurant',image_url:'assets/fresh.jpg'}
];
const foodSeed = [
 [1,1,'Margherita Pizza','Pizza',1200,'pizza','Classic cheese, tomatoes and fresh basil.'],
 [2,1,'Pepperoni Pizza','Pizza',1600,'pepperoni','A generous layer of pepperoni and melted cheese.'],
 [3,2,'Zinger Burger','Burger',650,'chicken','Crispy chicken and a signature house sauce.'],
 [4,2,'Beef Burger','Burger',850,'beef','A juicy beef patty with fresh vegetables.'],
 [5,2,'Chicken Wings','Fast Food',750,'wings','Crispy wings tossed in a spicy glaze.'],
 [6,2,'French Fries','Fast Food',300,'fries','Golden, crunchy and lightly salted.'],
 [7,3,'Chocolate Cake','Dessert',450,'cake','A rich slice of chocolate cake.'],
 [8,3,'Ice Cream','Dessert',250,'icecream','Creamy scoops of a classic favourite.'],
 [9,3,'Fresh Juice','Drinks',200,'juice','Refreshing seasonal fruit juice.']
].map(([id,restaurant_id,name,category,price,img,description])=>({id,restaurant_id,name,category,price,image_url:'assets/'+img+'.jpg',description,is_available:true}));
const assets = Object.fromEntries([...restaurantSeed,...foodSeed].map(i=>[i.name,i.image_url]));
const categories = ['All','Pizza','Burger','Fast Food','Dessert','Drinks'];
const steps = ['pending','accepted','preparing','ready','picked_up','delivered'];
let mode = load('mode','live') === 'demo' ? 'demo' : 'live';
let liveReady = false, session = null, profile = null, restaurants = [], foods = [], orders = [], users = [], restaurantFilter = null, category = 'All', cart = [], view = 'store', authMode='login', toastTimer, working = false;
let demoRole = load('demoRole','customer'), demoOrders = load('demoOrders',[]), demoRestaurants = load('demoRestaurants',restaurantSeed), demoFoods = load('demoFoods',foodSeed);
const demoRoles = ['customer','restaurant','rider','admin'];
const role = () => profile?.role || 'guest';
const image = item => assets[item.name] || (/^https:\/\//i.test(item.image_url||'') ? item.image_url : 'assets/fresh.jpg');
const photo = (item,cls='') => '<img '+(cls?'class="'+cls+'" ':'')+'src="'+escapeHTML(image(item))+'" alt="'+escapeHTML(item.name)+'" loading="lazy">';
function toast(msg, error=false){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').className=error?'error':'';$('toast').hidden=false;toastTimer=setTimeout(()=>{$('toast').hidden=true},4200)}
function status(msg, kind=''){ $('connection').textContent=msg;$('status-dot').className='status-dot '+kind }
function checked(result){if(result.error)throw Error(result.error.message);return result.data}
function withTimeout(p,ms=12000){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Error('Connection timed out. Check your internet or database setup.')),ms))])}
async function run(fn,button){if(working)return;working=true;if(button)button.disabled=true;try{await fn()}catch(error){console.error(error);toast(error.message||'Something went wrong',true)}finally{working=false;if(button?.isConnected)button.disabled=false;renderCart()}}
function storeCart(){save('cart_'+mode,cart)}
function hydrateCart(){cart=load('cart_'+mode,[]).filter(i=>Number.isInteger(i.quantity)&&i.quantity>0)}
function setDemoProfile(){profile={id:demoRole,full_name:'Demo '+titleCase(demoRole),role:demoRole};session=null}
function updateAccount(){ $('account-btn').textContent=profile ? (profile.full_name?.split(' ')[0]||titleCase(role()))+' ▾' : 'Sign in';$('dashboard-nav').textContent=role()==='guest'||role()==='customer'?'My orders':'Dashboard';$('mode-btn').textContent=mode==='demo'?'Switch to live database':'Try demo mode'}
async function loadLiveCatalog(){
 if(!db)throw Error('Supabase library unavailable.');
 const [r,f]=await withTimeout(Promise.all([db.from('restaurants').select('*').order('id'),db.from('food_items').select('*').order('id')]));
 restaurants=checked(r)||[];foods=checked(f)||[];liveReady=true;status('Live database connected','online');
}
async function getProfile(){session=checked(await withTimeout(db.auth.getSession())).session;profile=null;if(session){profile=checked(await withTimeout(db.from('profiles').select('*').eq('id',session.user.id).single()))}}
async function initMode(){
 $('mode-btn').disabled=true;try{
 restaurantFilter=null;category='All';$('search').value='';hydrateCart();updateAccount();renderCart();
 if(mode==='demo'){setDemoProfile();restaurants=demoRestaurants;foods=demoFoods;status('Demo mode · data saved in this browser');updateAccount();renderStore();return}
 session=null;profile=null;restaurants=[];foods=[];liveReady=false;status('Connecting to Supabase…');updateAccount();renderStore();
 try{await getProfile();await loadLiveCatalog();updateAccount();renderStore()}catch(e){status('Live database unavailable · '+e.message,'error');renderStore()}
 } finally { $('mode-btn').disabled=false; }
}
function renderStore(){
 const availableRestaurants=restaurants.filter(r=>r.is_open);
 $('kitchen-count').textContent=availableRestaurants.length;$('dish-count').textContent=foods.filter(f=>f.is_available&&availableRestaurants.some(r=>r.id===f.restaurant_id)).length;
 $('restaurant-grid').innerHTML=availableRestaurants.length?availableRestaurants.map(r=>'<button class="restaurant-card '+(restaurantFilter===r.id?'selected':'')+'" data-action="restaurant" data-id="'+r.id+'">'+photo(r)+'<div class="restaurant-info"><h3>'+escapeHTML(r.name)+'</h3><p>'+escapeHTML(r.description||'Local kitchen')+'</p><small>● Open now</small></div><span class="card-arrow">›</span></button>').join(''):'<div class="empty">'+(mode==='live'&&!liveReady?'Connect your database using setup.sql, or try demo mode above.':'No open restaurants right now.')+'</div>';
 $('filters').innerHTML=categories.map(c=>'<button class="filter '+(category===c?'active':'')+'" data-action="category" data-value="'+c+'">'+(c==='Burger'?'Burgers':c==='Dessert'?'Desserts':c)+'</button>').join('');
 const search=$('search').value.trim().toLowerCase();
 const filtered=foods.filter(f=>f.is_available&&availableRestaurants.some(r=>r.id===f.restaurant_id)&&(!restaurantFilter||f.restaurant_id===restaurantFilter)&&(category==='All'||f.category===category)&&[f.name,f.description,f.category,restaurants.find(r=>r.id===f.restaurant_id)?.name].join(' ').toLowerCase().includes(search));
 $('menu-subtitle').textContent=restaurantFilter?(restaurants.find(r=>r.id===restaurantFilter)?.name||'Selected kitchen')+' · '+filtered.length+' dishes':filtered.length+' delicious dishes to explore.';
 $('food-grid').innerHTML=filtered.length?filtered.map(f=>'<article class="food-card"><div class="food-photo">'+photo(f)+'<span class="food-tag">'+escapeHTML(f.category||'Food')+'</span></div><div class="food-info"><div class="restaurant-name">'+escapeHTML(restaurants.find(r=>r.id===f.restaurant_id)?.name||'FoodEase')+'</div><h3>'+escapeHTML(f.name)+'</h3><p>'+escapeHTML(f.description||'Freshly prepared for you.')+'</p><div class="food-bottom"><span class="price">'+money(f.price)+'</span><button class="primary add-button" data-action="add" data-id="'+f.id+'">+ Add to cart</button></div></div></article>').join(''):'<div class="empty">No dishes match your selection. <button class="text-button" data-action="clear">Clear filters</button></div>';
}
function browse(target){view='store';$('dashboard').hidden=true;$('storefront').hidden=false;closeCart();if(target==='home')window.scrollTo({top:0,behavior:'smooth'});else if(target)requestAnimationFrame(()=>$(target).scrollIntoView({behavior:'smooth'}))}
function changeCart(id,delta){const existing=cart.find(i=>i.id===id);if(existing){existing.quantity=Math.min(99,existing.quantity+delta);if(existing.quantity<=0)cart=cart.filter(i=>i.id!==id)}else if(delta>0){const f=foods.find(i=>i.id===id&&i.is_available&&restaurants.some(r=>r.id===i.restaurant_id&&r.is_open));if(!f)return toast('That item is not available.',true);cart.push({...f,quantity:1})}storeCart();renderCart()}
function renderCart(){
 $('cart-count').textContent=cart.reduce((n,i)=>n+i.quantity,0);
 $('cart-total').textContent=money(cart.reduce((n,i)=>n+Number(i.price)*i.quantity,0));
 $('checkout-btn').disabled=!cart.length||working;
 $('cart-items').innerHTML=cart.length?cart.map(i=>'<div class="cart-item">'+photo(i)+'<div><h3>'+escapeHTML(i.name)+'</h3><p>'+money(i.price)+' each</p><div class="qty"><button data-action="minus" data-id="'+i.id+'" aria-label="Decrease quantity">−</button><span>'+i.quantity+'</span><button data-action="plus" data-id="'+i.id+'" aria-label="Increase quantity">+</button></div></div><div><b>'+money(i.price*i.quantity)+'</b><br><button class="remove" data-action="remove" data-id="'+i.id+'">Remove</button></div></div>').join(''):'<div class="empty">Your cart is empty.<br>Discover something delicious.</div>';
}
function openCart(){$('overlay').hidden=false;$('cart-panel').hidden=false;document.body.style.overflow='hidden';renderCart()}
function closeCart(){$('overlay').hidden=true;$('cart-panel').hidden=true;document.body.style.overflow=''}
function modal(title,html){closeCart();$('modal-title').textContent=title;$('modal-body').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
function closeModal(){if($('modal').open)$('modal').close()}
function showAuth(which='login'){
 authMode=which;const signup=which==='signup';
 modal(signup?'Create your account':'Welcome back','<p>'+ (signup?'Register as a customer.':'Sign in to FoodEase with your email.') +'</p><form id="auth-form">'+(signup?'<label for="name">Full name</label><input id="name" name="name" required maxlength="100" autocomplete="name">':'')+'<label for="email">Email address</label><input id="email" name="email" type="email" required autocomplete="email"><label for="password">Password</label><input id="password" name="password" type="password" required minlength="6" autocomplete="'+(signup?'new-password':'current-password')+'"><button class="primary full" type="submit">'+(signup?'Create account':'Sign in')+'</button></form><div class="form-switch"><button class="text-button" data-action="'+(signup?'login':'signup')+'">'+(signup?'Already registered? Sign in':'New to FoodEase? Create an account')+'</button></div>');
}
function account(){
 if(mode==='demo'){modal('Choose demo role','<p>These roles are only simulated locally and do not grant access to the live database.</p><div class="order-actions">'+demoRoles.map(r=>'<button class="'+(r===demoRole?'primary':'ghost')+'" data-action="demo-role" data-value="'+r+'">'+titleCase(r)+'</button>').join('')+'</div><button class="primary full" data-action="dashboard">Open '+titleCase(demoRole)+' dashboard</button>');return}
 if(!profile){showAuth();return}
 modal('Your account','<p><b>'+escapeHTML(profile.full_name||session?.user?.email)+'</b><br>'+escapeHTML(session?.user?.email)+'<br>Role: '+escapeHTML(titleCase(role()))+'</p><button class="primary full" data-action="dashboard">Open dashboard</button><button class="ghost full" data-action="logout">Sign out</button>');
}
async function authenticate(form){if(!db||mode!=='live')throw Error('Switch to live database first.');const data=new FormData(form),email=data.get('email'),password=data.get('password');if(authMode==='signup'){
 const response=checked(await withTimeout(db.auth.signUp({email,password,options:{data:{full_name:data.get('name')},emailRedirectTo:location.origin+location.pathname}})));if(!response.session){closeModal();toast('Account created. Check your email to verify, then sign in.');return}
 }else checked(await withTimeout(db.auth.signInWithPassword({email,password})));
 await getProfile();await loadLiveCatalog();updateAccount();renderStore();closeModal();toast('Welcome, '+(profile?.full_name||'FoodEase user')+'!');if(role()!=='customer')await dashboard();
}
function checkout(){
 if(!cart.length)return;
 if(!profile){showAuth();toast('Sign in before placing your order.');return}
 if(role()!=='customer'){toast('Switch to a customer account to order.',true);return}
 modal('Checkout','<p>Confirm delivery details. Items from different kitchens are split into separate orders.</p><form id="checkout-form"><label for="address">Delivery address</label><textarea id="address" name="address" required minlength="5" maxlength="500" placeholder="House, street, area, city"></textarea><label for="payment">Payment method</label><select id="payment" name="payment"><option value="cod">Cash on delivery</option><option value="online">Online payment (simulation only)</option></select><div class="notice">No real card information is collected. Online payment is a university demonstration.</div><div class="total-row"><span>Estimated total</span><strong>'+money(cart.reduce((n,i)=>n+i.quantity*Number(i.price),0))+'</strong></div><button class="primary full" type="submit">Place order</button></form>');
}
async function placeOrder(form){
 if(role()!=='customer'||!cart.length)throw Error('Please sign in as a customer and add food.');
 const f=new FormData(form),address=String(f.get('address')).trim(),payment=f.get('payment');if(address.length<5)throw Error('Enter a complete delivery address.');
 if(mode==='demo'){
 const grouped=new Map();
 for(const c of cart){const item=demoFoods.find(x=>x.id===c.id&&x.is_available&&demoRestaurants.some(r=>r.id===x.restaurant_id&&r.is_open));if(!item)throw Error('An item is no longer available. Remove it and try again.');const list=grouped.get(item.restaurant_id)||[];list.push({...item,quantity:c.quantity});grouped.set(item.restaurant_id,list)}
 let id=Math.max(Date.now(),...demoOrders.map(o=>o.id+1));
 for(const [restaurant_id,items] of grouped){const total=items.reduce((n,i)=>n+Number(i.price)*i.quantity,0);demoOrders.unshift({id:id++,customer_id:profile.id,restaurant_id,delivery_address:address,total,status:'pending',payment_method:payment,created_at:new Date().toISOString(),order_items:items.map(i=>({item_name:i.name,quantity:i.quantity,unit_price:i.price})),deliveries:[{rider_id:null,status:'waiting'}],reviews:[]})}
 save('demoOrders',demoOrders);
 }else{
 if(!liveReady)throw Error('Live database connection is unavailable.');
 checked(await withTimeout(db.rpc('fe_checkout',{p_address:address,p_payment:payment,p_items:cart.map(i=>({id:i.id,quantity:i.quantity}))})));
 }
 cart=[];storeCart();renderCart();closeModal();toast('Order placed successfully!');await dashboard();
}
async function fetchDashboard(){
 const r=role();
 if(mode==='demo'){
 orders=demoOrders.filter(o=>r==='admin'||r==='restaurant'||(r==='customer'&&o.customer_id===profile.id)||(r==='rider'&&(o.status==='ready'||o.deliveries?.some(d=>d.rider_id==='rider'))));
 users=demoRoles.map(x=>({id:x,full_name:'Demo '+titleCase(x),role:x}));restaurants=demoRestaurants;foods=demoFoods;return;
 }
 if(!db||!liveReady)throw Error('Live database unavailable. Check the connection.');
 const results=await withTimeout(Promise.all([db.from('orders').select('*,order_items(*),deliveries(*),reviews(*)').order('created_at',{ascending:false}),db.from('restaurants').select('*').order('id'),db.from('food_items').select('*').order('id'),...(r==='admin'?[db.from('profiles').select('id,full_name,role').order('full_name')]:[])]));
 orders=(checked(results[0])||[]).map(o=>({...o,deliveries:Array.isArray(o.deliveries)?o.deliveries:(o.deliveries?[o.deliveries]:[])}));restaurants=checked(results[1])||[];foods=checked(results[2])||[];users=r==='admin'?(checked(results[3])||[]):[];
}
async function dashboard(){
 if(!profile){showAuth();return}
 closeModal();closeCart();view='dashboard';$('storefront').hidden=true;$('dashboard').hidden=false;window.scrollTo({top:0,behavior:'smooth'});
 $('role-label').textContent=titleCase(role())+' dashboard';$('dashboard-title').textContent={customer:'My orders',restaurant:'Kitchen manager',rider:'Delivery centre',admin:'Admin overview'}[role()]||'Dashboard';
 $('dashboard-description').textContent={customer:'Track your orders from kitchen to doorstep.',restaurant:'Manage incoming orders and dish availability.',rider:'Claim ready orders and update your deliveries.',admin:'Manage platform accounts, restaurants and orders.'}[role()]||'';
 $('dashboard-content').innerHTML='<div class="empty">Loading orders…</div>';$('metrics').innerHTML='';
 try{await fetchDashboard();renderDashboard()}catch(e){$('dashboard-content').innerHTML='<div class="empty">'+escapeHTML(e.message)+' <button class="text-button" data-action="refresh">Try again</button></div>';toast(e.message,true)}
}
function allowedActions(o){
 const r=role(),s=o.status,d=o.deliveries?.[0],actions=[];
 if((r==='restaurant'||r==='admin')&&s==='pending')actions.push(['accepted','Accept'],['cancelled','Reject']);
 if((r==='restaurant'||r==='admin')&&s==='accepted')actions.push(['preparing','Start preparing']);
 if((r==='restaurant'||r==='admin')&&s==='preparing')actions.push(['ready','Mark ready']);
 if(r==='customer'&&s==='pending')actions.push(['cancelled','Cancel order']);
 if(r==='rider'&&s==='ready'&&(!d?.rider_id||d.rider_id===profile.id))actions.push(['picked_up','Claim & pick up']);
 if((r==='rider'&&d?.rider_id===profile.id||r==='admin')&&s==='picked_up')actions.push(['delivered','Mark delivered']);
 return actions;
}
function orderCard(o){
 const s=o.status, restaurant=restaurants.find(r=>r.id===o.restaurant_id),index=steps.indexOf(s),actions=allowedActions(o),canReview=role()==='customer'&&s==='delivered'&&!o.reviews?.length;
 return '<article class="order-card"><div class="order-head"><div><h3>Order #'+escapeHTML(o.id)+' · '+escapeHTML(restaurant?.name||'Restaurant')+'</h3><p>'+escapeHTML(new Date(o.created_at).toLocaleString())+'</p></div><span class="status '+escapeHTML(s)+'">'+escapeHTML(titleCase(s))+'</span></div><p>'+escapeHTML((o.order_items||[]).map(i=>i.item_name+' × '+i.quantity).join(' · '))+'</p><p><b>'+money(o.total)+'</b> · '+(o.payment_method==='online'?'Online demo payment':'Cash on delivery')+'</p><p>Delivery: '+escapeHTML(o.delivery_address)+'</p>'+(s==='cancelled'?'':'<div class="progress" aria-label="Order progress">'+steps.map((_,i)=>'<span class="'+(i<=index?'done':'')+'"></span>').join('')+'</div><small>'+escapeHTML(titleCase(s))+' · Step '+(index+1)+' of '+steps.length+'</small>')+'<div class="order-actions">'+actions.map(([next,label])=>'<button class="'+(next==='cancelled'?'ghost':'primary')+'" data-action="order-status" data-id="'+o.id+'" data-value="'+next+'">'+label+'</button>').join('')+(canReview?'<button class="ghost" data-action="review" data-id="'+o.id+'">Rate order</button>':'')+'</div></article>'
}
function renderDashboard(){
 const r=role(),completed=orders.filter(o=>o.status==='delivered').length,active=orders.filter(o=>!['delivered','cancelled'].includes(o.status)).length;
 $('metrics').innerHTML=[['Total orders',orders.length],['In progress',active],['Delivered',completed]].map(([label,n])=>'<div class="metric"><small>'+label+'</small><strong>'+n+'</strong></div>').join('');
 let html='<h2 style="font-size:1.3rem;margin:28px 0 10px">Orders</h2>'+(orders.length?orders.map(orderCard).join(''):'<div class="empty">No orders to show yet.</div>');
 if(r==='restaurant'||r==='admin'){
 const mine=restaurants.filter(x=>r==='admin'||x.owner_id===profile.id);
 html+='<section class="dashboard-block"><h2>Restaurant management</h2>'+(mine.length?mine.map(x=>'<div class="manage-row"><div><h3>'+escapeHTML(x.name)+'</h3><small>'+ (x.is_open?'Open':'Closed')+'</small></div><button class="ghost" data-action="restaurant-toggle" data-id="'+x.id+'">'+(x.is_open?'Close kitchen':'Open kitchen')+'</button>'+(r==='admin'&&mode==='live'?'<select aria-label="Restaurant owner" data-owner="'+x.id+'"><option value="">Unassigned</option>'+users.filter(u=>u.role==='restaurant').map(u=>'<option value="'+escapeHTML(u.id)+'" '+(u.id===x.owner_id?'selected':'')+'>'+escapeHTML(u.full_name||u.id)+'</option>').join('')+'</select><button class="ghost" data-action="assign-owner" data-id="'+x.id+'">Assign</button>':'')+'</div>').join(''):'<div class="empty">No kitchen assigned. Ask the admin to assign one.</div>')+'</section>';
 const dishes=foods.filter(f=>mine.some(x=>x.id===f.restaurant_id));
 html+='<section class="dashboard-block"><h2>Menu availability</h2>'+(dishes.length?dishes.map(f=>'<div class="manage-row"><div><h3>'+escapeHTML(f.name)+'</h3><small>'+money(f.price)+' · '+(f.is_available?'Available':'Unavailable')+'</small></div><button class="ghost" data-action="food-toggle" data-id="'+f.id+'">'+(f.is_available?'Mark unavailable':'Make available')+'</button></div>').join(''):'<div class="empty">No menu items assigned.</div>')+'</section>';
 }
 if(r==='admin')html+='<section class="dashboard-block"><h2>User management</h2>'+(mode==='demo'?'<p class="notice">Demo roles are fixed. Switch to live mode to change registered users’ roles.</p>':users.map(u=>'<div class="manage-row"><div><h3>'+escapeHTML(u.full_name||u.id)+'</h3><small>'+escapeHTML(u.id)+'</small></div><select aria-label="User role" data-user="'+escapeHTML(u.id)+'" '+(u.id===profile.id?'disabled':'')+'>'+demoRoles.map(x=>'<option value="'+x+'" '+(x===u.role?'selected':'')+'>'+titleCase(x)+'</option>').join('')+'</select><button class="ghost" data-action="set-role" data-value="'+escapeHTML(u.id)+'" '+(u.id===profile.id?'disabled':'')+'>Save role</button></div>').join(''))+'</section>';
 $('dashboard-content').innerHTML=html;
}
async function orderStatus(id,next){
 const o=orders.find(x=>x.id===id);
 if(!o||!allowedActions(o).some(([s])=>s===next))throw Error('This action is not allowed.');
 if(mode==='demo'){const order=demoOrders.find(x=>x.id===id);order.status=next;if(next==='picked_up'){order.deliveries=[{rider_id:profile.id,status:'picked_up'}]}if(next==='delivered')order.deliveries[0].status='delivered';save('demoOrders',demoOrders)}
 else checked(await withTimeout(db.rpc('fe_order_status',{p_order:id,p_status:next})));
 toast('Order updated to '+titleCase(next));await dashboard()
}
async function toggleAvailability(kind,id){
 const table=kind==='food'?'food_items':'restaurants',col=kind==='food'?'is_available':'is_open',arr=kind==='food'?foods:restaurants,item=arr.find(x=>x.id===id);if(!item)throw Error('Item not found.');
 if(mode==='demo'){item[col]=!item[col];save(kind==='food'?'demoFoods':'demoRestaurants',arr)}
 else checked(await withTimeout(db.rpc('fe_availability',{p_kind:table,p_id:id,p_available:!item[col]})));
 toast('Availability updated.');await dashboard();renderStore()
}
function review(id){modal('Rate your order','<p>Share your experience with this restaurant.</p><form id="review-form" data-order="'+id+'"><label for="rating">Rating</label><select name="rating" id="rating"><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select><label for="comment">Comment (optional)</label><textarea name="comment" id="comment" maxlength="500"></textarea><button class="primary full" type="submit">Submit review</button></form>')}
async function submitReview(form){const id=Number(form.dataset.order),f=new FormData(form),rating=Number(f.get('rating')),comment=String(f.get('comment'));
 if(mode==='demo'){const o=demoOrders.find(o=>o.id===id&&o.customer_id===profile.id&&o.status==='delivered'&&!o.reviews.length);if(!o)throw Error('Review is not available.');o.reviews.push({rating,comment});save('demoOrders',demoOrders)}
 else checked(await withTimeout(db.rpc('fe_review',{p_order:id,p_rating:rating,p_comment:comment})));
 closeModal();toast('Thank you for your review!');await dashboard()
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=Number(b.dataset.id),v=b.dataset.value;e.preventDefault();
 switch(a){
 case 'browse':closeModal();browse('home');break;case 'restaurants':browse('restaurants');break;case 'menu':browse('menu');break;
 case 'clear':restaurantFilter=null;category='All';$('search').value='';browse('menu');renderStore();break;
 case 'restaurant':restaurantFilter=id;category='All';$('search').value='';renderStore();browse('menu');break;
 case 'category':category=v;renderStore();break;
 case 'cart':openCart();break;case 'close':closeCart();break;case 'close-modal':closeModal();break;
 case 'add':changeCart(id,1);toast('Added to your cart');break;
 case 'plus':changeCart(id,1);break;case 'minus':changeCart(id,-1);break;case 'remove':cart=cart.filter(x=>x.id!==id);storeCart();renderCart();break;
 case 'checkout':checkout();break;case 'account':account();break;case 'signup':showAuth('signup');break;case 'login':showAuth('login');break;
 case 'dashboard':await run(dashboard,b);break;case 'refresh':await run(dashboard,b);break;
 case 'mode':await run(async()=>{mode=mode==='demo'?'live':'demo';save('mode',mode);closeModal();browse();await initMode();toast(mode==='demo'?'Demo mode enabled':'Switched to live database')},b);break;
 case 'demo-role':if(mode==='demo'&&demoRoles.includes(v)){demoRole=v;save('demoRole',v);setDemoProfile();updateAccount();closeModal();await run(dashboard,b)}break;
 case 'logout':await run(async()=>{checked(await db.auth.signOut());profile=null;session=null;closeModal();browse();await initMode();toast('Signed out')},b);break;
 case 'order-status':await run(()=>orderStatus(id,v),b);break;
 case 'restaurant-toggle':await run(()=>toggleAvailability('restaurant',id),b);break;case 'food-toggle':await run(()=>toggleAvailability('food',id),b);break;
 case 'review':review(id);break;
 case 'set-role':await run(async()=>{const field=Array.from(document.querySelectorAll('[data-user]')).find(x=>x.dataset.user===v);if(!field)throw Error('Select a role.');checked(await db.rpc('fe_admin_role',{p_user:v,p_role:field.value}));toast('Role updated');await dashboard()},b);break;
 case 'assign-owner':await run(async()=>{const field=document.querySelector('[data-owner="'+id+'"]');checked(await db.rpc('fe_admin_owner',{p_restaurant:id,p_owner:field.value||null}));toast('Restaurant owner updated');await dashboard()},b);break;
 }
});
document.addEventListener('submit',async e=>{e.preventDefault();const form=e.target,button=form.querySelector('button[type=submit]');if(form.id==='auth-form')await run(()=>authenticate(form),button);if(form.id==='checkout-form')await run(()=>placeOrder(form),button);if(form.id==='review-form')await run(()=>submitReview(form),button)});
$('search').addEventListener('input',renderStore);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCart()});
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&!e.target.src.endsWith('/assets/fresh.jpg'))e.target.src='assets/fresh.jpg'},true);
initMode();
document.getElementById("search").addEventListener("keydown", function(e) {
    if (e.key === "Enter") {
        e.preventDefault();
        browse("menu");
    }
});