import { useEffect,useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { Button,Drawer,Modal,Select,Input,InputNumber,Empty,Alert,ConfigProvider,Pagination, Tag, Spin, Popconfirm } from 'antd';
import { ShopOutlined,ShoppingOutlined,SearchOutlined,ArrowRightOutlined,HeartOutlined,HeartFilled,DeleteOutlined } from '@ant-design/icons';
import {api,money,roles,statuses,weekdays} from './types';
import type {Market,Product,Offer,Company,Template} from './types';
import {Workspace} from './Workspace';
import {Enrollment,OrderDiscussion} from './Operations';
import {BuyerTools} from './BuyerTools';
import './market.css';

const categoryBadges:Record<string,{icon:string;bg:string}>={
 Овощи:{icon:'🥬',bg:'#eaf4ea'},
 Молочное:{icon:'🥛',bg:'#edf4fb'},
 Рыба:{icon:'🐟',bg:'#e8f5f6'},
 Фрукты:{icon:'🍎',bg:'#fbeeea'},
 Выпечка:{icon:'🥐',bg:'#faf2e4'},
 Бакалея:{icon:'🌾',bg:'#f5f1e3'},
 Мясо:{icon:'🥩',bg:'#faecec'},
 Напитки:{icon:'☕',bg:'#f2eee9'},
};

type Cart=Record<number,number>;
const storageKey='sv-market-cart-v1';
function savedCart():Cart{
 try {const value=JSON.parse(localStorage.getItem(storageKey)||'{}');return Object.fromEntries(Object.entries(value).filter(([k,v])=>Number(k)>0&&typeof v==='number'&&Number.isSafeInteger(v)&&v>0)) as Cart;}catch{return {};}
}
function dateAfter(days:number){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date());
 const date=new Date(today+'T12:00:00Z'); date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);
}
function dateOptions(company:Company) {
 return Array.from({length:61-company.lead_days},(_,index)=>dateAfter(company.lead_days+index))
  .filter(date=>company.delivery_days.includes(new Date(date+'T12:00:00Z').getUTCDay()||7))
  .map(value=>({value,label:new Intl.DateTimeFormat('ru-RU',{weekday:'short',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'))}));
}
export default function App(){
 const cache=useQueryClient();
 const query=useQuery({queryKey:['market'],queryFn:()=>api<Market>('market'),retry:3,retryDelay:attempt=>Math.min(1000*2**attempt,4000)});
 const d=query.data, role=d?.user?.role||'', buyer=role.startsWith('buyer');
 const [view,setView]=useState('Каталог'),[search,setSearch]=useState(''),[cat,setCat]=useState(0),[supplier,setSupplier]=useState(0),[page,setPage]=useState(1),[sort,setSort]=useState('catalog'),[stock,setStock]=useState(false);
 const [enrollment,setEnrollment]=useState(false);
 const [login,setLogin]=useState(false),[product,setProduct]=useState<Product|null>(null),[basket,setBasket]=useState(false),[cart,setCart]=useState<Cart>(savedCart);
 const [address,setAddress]=useState('ул. Центральная, 12, ресторан «Порт»'),[note,setNote]=useState(''),[dates,setDates]=useState<Record<number,string>>({});
 const [template,setTemplate]=useState<Template['lines']|null>(null),[templateName,setTemplateName]=useState('');
 const [favoritesOnly,setFavoritesOnly]=useState(false),[tomorrow,setTomorrow]=useState(false),[maxPrice,setMaxPrice]=useState<number|null>(null);
 const [offerSort,setOfferSort]=useState('price'),[orderStatus,setOrderStatus]=useState('all');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const checkoutKey=useRef(crypto.randomUUID()),lock=useRef(false);
 useEffect(()=>{localStorage.setItem(storageKey,JSON.stringify(cart));checkoutKey.current=crypto.randomUUID();},[cart,address,note,dates]);
 useEffect(()=>{setPage(1);},[search,cat,supplier,stock,sort,favoritesOnly,tomorrow,maxPrice]);
 async function act(path:string,data:unknown,done?:()=>void){
  if(lock.current)return; lock.current=true;setBusy(true);setError('');setNotice('');
  try {await api(path,data);done?.();await cache.invalidateQueries({queryKey:['market']});}
  catch(e){setError(e instanceof Error?e.message:'Ошибка запроса');await query.refetch();}
  finally{lock.current=false;setBusy(false);}
 }
 const name=(id:number)=>d?.companies.find(c=>c.id===id)?.name||'Компания №'+id;
 const byProduct=new Map<number,Offer[]>();
 for(const o of d?.offers||[]) {const offers=byProduct.get(o.product)||[];offers.push(o);byProduct.set(o.product,offers);}
 const companies=new Map(d?.companies.map(company=>[company.id,company]));
 const nextDay=dateAfter(1),nextWeekday=new Date(nextDay+'T12:00:00Z').getUTCDay()||7;
 const matching=(p:Product)=>(byProduct.get(p.id)||[]).filter(o=>{
   const company=companies.get(o.supplier);
   return company?.active&&(!supplier||o.supplier===supplier)&&(!stock||o.stock>=o.pack)&&
     (!maxPrice||o.price===null||o.price<=maxPrice)&&(!tomorrow||(company.lead_days===1&&company.delivery_days.includes(nextWeekday)));
 });
 const includedCategories=new Set([cat]);
 for (const category of d?.categories||[]) {
  if(category.parent!==null&&includedCategories.has(category.parent))includedCategories.add(category.id);
 }
 const filtered=(d?.products||[]).filter(p=>p.approved&&(!favoritesOnly||d?.favorites?.includes(p.id))&&(!cat||includedCategories.has(p.category))&&p.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())&&matching(p).length);
 if(sort==='price')filtered.sort((a,b)=>(matching(a)[0].price||0)-(matching(b)[0].price||0));
 const suppliers=(d?.companies||[]).filter(c=>c.active&&c.kind==='supplier');
 const lines=(d?.offers||[]).filter(o=>cart[o.id]>0&&companies.get(o.supplier)?.active);
 const groups=[...new Set(lines.map(o=>o.supplier))];
 const availableDates=Object.fromEntries(suppliers.filter(item=>groups.includes(item.id)).map(item=>[item.id,dateOptions(item)]));
 const chosenDate=(id:number)=>availableDates[id]?.find(date=>date.value===dates[id])?.value||availableDates[id]?.[0]?.value;
 const selectedProductOffers=(product?byProduct.get(product.id)||[]:[]).filter(offer=>companies.get(offer.supplier)?.active);
 if(offerSort==='delivery')selectedProductOffers.sort((a,b)=>companies.get(a.supplier)!.lead_days-companies.get(b.supplier)!.lead_days);
 if(offerSort==='minimum')selectedProductOffers.sort((a,b)=>companies.get(a.supplier)!.minimum-companies.get(b.supplier)!.minimum);
 const sum=(rows:Offer[])=>rows.reduce((n,o)=>n+(o.price||0)*cart[o.id],0);
 const setQuantity=(id:number,n:number)=>setCart(prev=>{const next={...prev};if(n)next[id]=n;else delete next[id];return next;});
 function startTemplate(items:Template['lines']){setTemplateName('');setTemplate(items);}
 function loadLines(items:Template['lines']){
  const activeIds=new Set(d?.offers.map(offer=>offer.id));
  const available=items.filter(item=>activeIds.has(item.id));
  setCart(previous=>({...previous,...Object.fromEntries(available.map(item=>[item.id,item.quantity]))}));
  if(available.length!==items.length)setNotice('Часть предложений больше недоступна.');
  setBasket(true);
 }
 const discountPct=(o:Offer)=>(o.base_price&&o.price!==null&&o.price<o.base_price)?Math.round((1-o.price/o.base_price)*100):0;
 const cartStockIssue=lines.some(o=>cart[o.id]>o.stock||o.stock<o.pack);
 function changeRole(r:string){void act(r?'login':'logout',{role:r},()=>{setLogin(false);setProduct(null);setBasket(false);setView('Каталог');setFavoritesOnly(false);setMaxPrice(null);});}
 return <ConfigProvider theme={{token:{colorPrimary:'#215743',borderRadius:8,fontFamily:'Inter, Arial, sans-serif'}}}>
 <header><div className="brand"><i>SV</i><span>маркет</span></div><nav>{['Каталог','Поставщики',...(role?['Заказы']:[]),...(buyer?['Закупки']:[]),...(role&&!buyer?['Кабинет']:[])].map(v=><button className={view===v?'active':''} onClick={()=>setView(v)} key={v}>{v}</button>)}</nav><div className="actions"><Button onClick={()=>setLogin(true)}>{roles[role]||'Демо-вход'}</Button><Button aria-label="Открыть корзину" icon={<ShoppingOutlined/>} onClick={()=>{if(buyer){setBasket(true);void query.refetch();}else setLogin(true);}}>{Object.keys(cart).length}</Button></div></header>
 <main>{(error||query.error)&&<Alert type="error" showIcon message={error||query.error?.message} action={<Button onClick={()=>{setError('');void query.refetch();}}>Обновить</Button>}/>}
 {notice&&<Alert type="success" showIcon message={notice} closable onClose={()=>setNotice('')}/>}
 {view==='Каталог'&&<><section className="hero">
   <div className="hero-copy">
    <small><ShopOutlined/> Оптовая площадка для HoReCa</small>
    <h1>Рынок для<br/>ресторанов и отелей.</h1>
    <p>Сравнивайте предложения поставщиков и оформляйте закупки для всей кухни и отеля одной корзиной.</p>
    <a className="hero-link" href="#catalog">К каталогу <ArrowRightOutlined/></a>
   </div>
   <div className="hero-photo" aria-hidden="true"/>
 </section>
 <section id="catalog"><div className="heading"><h2>Каталог продуктов</h2><Input prefix={<SearchOutlined/>} allowClear placeholder="Найти продукт" aria-label="Поиск" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <div className="chips">{[{id:0,name:'Все категории'},...(d?.categories||[])].map(c=><button key={c.id} className={cat===c.id?'on':''} onClick={()=>setCat(c.id)}>{c.name}</button>)}</div>
 <div className="filters"><Select aria-label="Поставщик" value={supplier} onChange={setSupplier} options={[{value:0,label:'Все поставщики'},...suppliers.map(c=>({value:c.id,label:c.name}))]}/><label><input type="checkbox" checked={stock} onChange={e=>setStock(e.target.checked)}/> В наличии</label><label><input type="checkbox" checked={tomorrow} onChange={e=>setTomorrow(e.target.checked)}/> Доставят завтра</label>{buyer&&<label><input type="checkbox" checked={favoritesOnly} onChange={e=>setFavoritesOnly(e.target.checked)}/> Избранное</label>}{role&&<InputNumber aria-label="Цена до" placeholder="Цена до, ₽" min={1} value={maxPrice} onChange={setMaxPrice}/>}{role&&<Select aria-label="Сортировка" value={sort} onChange={setSort} options={[{value:'catalog',label:'По каталогу'},{value:'price',label:'Сначала дешевле'}]}/>}<span>{filtered.length} позиций</span></div>
 {query.isLoading&&!d?<div className="loading-box"><Spin size="large"/><p>Пробуждаем базу и загружаем каталог…</p></div>:<div className="grid">{filtered.slice((page-1)*24,page*24).map(p=>{const os=matching(p);const best=os[0];const disc=discountPct(best);const catName=d?.categories.find(c=>c.id===p.category)?.name||'';const badge=categoryBadges[catName]||{icon:'📦',bg:'#eef1ea'};return <button className="card" key={p.id} onClick={()=>setProduct(p)}><div className="info"><div className="card-cat"><span className="card-badge" style={{background:badge.bg}} aria-hidden="true">{badge.icon}</span><small>{catName}</small></div><h3>{p.name}</h3><strong>{role?<>{'от '+money(best.price||0)}{disc>0&&<><s className="old-price">{money(best.base_price!)}</s><Tag color="green">-{disc}%</Tag></>}</>:'Цена после входа'}</strong><footer>{os.length===1?'1 поставщик':os.length+' поставщика'} <ArrowRightOutlined/></footer></div></button>;})}</div>}
 {!query.isLoading&&!filtered.length&&<Empty description="Товары не найдены"/>}<Pagination current={page} pageSize={24} total={filtered.length} onChange={setPage} showSizeChanger={false}/></section></>}
 {view==='Поставщики'&&<section><div className="heading"><h1>Поставщики</h1><Button onClick={()=>setEnrollment(true)}>Подать заявку</Button></div><div className="grid">{suppliers.map(c=><button className="supplier" key={c.id} onClick={()=>{setSupplier(c.id);setCat(0);setSearch('');setView('Каталог');}}><ShopOutlined/><h3>{c.name}</h3><p>{c.description||'Оптовые поставки для ресторанов, кафе и отелей'}</p><p>{c.delivery_days.map(day=>weekdays[day-1]).join(', ')} · от {c.lead_days} дн.</p><strong>Заказ от {money(c.minimum)}</strong></button>)}</div></section>}
 {d&&view==='Кабинет'&&<Workspace d={d} act={act} busy={busy}/>}
 {d&&view==='Закупки'&&<BuyerTools market={d} {...{act,busy}} load={loadLines}/>}
 {d&&view==='Заказы'&&<section><div className="heading"><h1>Заказы</h1><Select aria-label="Статус заказа" value={orderStatus} onChange={setOrderStatus} options={[{value:'all',label:'Все статусы'},...Object.entries(statuses).map(([value,label])=>({value,label}))]}/></div>{!d.orders.length&&<Empty description="Заказов пока нет"/>}{d.orders.filter(o=>orderStatus==='all'||o.status===orderStatus).map(o=><article key={o.id}><div className="row"><h3>Заказ №{o.id} · {name(o.supplier)}</h3><b>{statuses[o.status]}</b></div><p>{o.address} · {o.delivery} · {o.note}</p>{o.items.map(i=><p key={i.offer}>{i.name} × {i.quantity} · {money(i.price*i.quantity)}</p>)}<small>{o.events.map(e=>statuses[e.status]).join(' → ')}</small><OrderDiscussion key={o.id} order={o} {...{act,busy}}/><div className="filters">{buyer&&<Button onClick={()=>{loadLines(o.items.map(i=>({id:i.offer,quantity:i.quantity})));}}>Повторить заказ</Button>}{buyer&&<Button onClick={()=>startTemplate(o.items.map(i=>({id:i.offer,quantity:i.quantity})))}>Сохранить как шаблон</Button>}{(buyer&&o.status==='new'?['cancelled']:role.startsWith('supplier')?({new:['confirmed'],confirmed:['packing','dispute'],packing:['shipping','dispute'],shipping:['delivered','dispute'],delivered:['dispute']} as Record<string,string[]>)[o.status]||[]:role==='platform'&&o.status==='dispute'?['delivered','cancelled']:buyer&&['confirmed','packing','shipping','delivered'].includes(o.status)?['dispute']:[]).map(s=>s==='cancelled'&&buyer&&o.status==='new'?<Popconfirm key={s} title="Отменить заказ?" description="Остаток товара вернётся на склад поставщика." okText="Отменить заказ" cancelText="Назад" onConfirm={()=>void act('status',{id:o.id,status:s})}><Button disabled={busy}>{statuses[s]}</Button></Popconfirm>:<Button disabled={busy} key={s} onClick={()=>void act('status',{id:o.id,status:s})}>{statuses[s]}</Button>)}</div></article>)}</section>}
 </main><div className="bottom">SV маркет <span>Оптовые закупки для HoReCa</span></div>
 <Modal open={login} onCancel={()=>setLogin(false)} title="Войти в демо" footer={null}><p>Выберите роль, чтобы пройти сценарий закупки.</p><div className="rolelist">{Object.entries(roles).map(([r,n])=><Button disabled={busy} key={r} onClick={()=>changeRole(r)}>{n}</Button>)}{role&&<Button onClick={()=>changeRole('')}>Выйти</Button>}</div></Modal>
 <Enrollment open={enrollment} onClose={()=>setEnrollment(false)} {...{act,busy}}/>
 <Modal open={!!template} title="Шаблон закупки" onCancel={()=>setTemplate(null)} onOk={()=>void act('template',{name:templateName,lines:template},()=>{setTemplate(null);setNotice('Шаблон сохранён');})} okText="Сохранить шаблон" cancelText="Отмена" okButtonProps={{disabled:!templateName.trim(),loading:busy}}>
  <Input aria-label="Название шаблона" value={templateName} maxLength={100} onChange={event=>setTemplateName(event.target.value)}/>
 </Modal>
 <Drawer open={!!product} onClose={()=>setProduct(null)} title={product?.name} width={450}>{product&&<><div className="heading"><h2>Предложения</h2>{buyer&&<Button aria-label="Избранное" icon={d?.favorites?.includes(product.id)?<HeartFilled/>:<HeartOutlined/>} onClick={()=>void act('favorite',{id:product.id,active:!d?.favorites?.includes(product.id)})}/>}</div>
 <Select aria-label="Сортировка предложений" value={offerSort} onChange={setOfferSort} options={[{value:'price',label:'По цене'},{value:'delivery',label:'По сроку доставки'},{value:'minimum',label:'По сумме заказа'}]}/>
 {selectedProductOffers.map(o=>{const disc=discountPct(o);return <article key={o.id}><h3>{name(o.supplier)}</h3><p>В наличии {o.stock} уп. · Партия {o.pack} уп.</p><Tag>Доставка от {companies.get(o.supplier)?.lead_days} дн.</Tag><div className="row"><strong>{role?<>{money(o.price||0)}{disc>0&&<><s className="old-price">{money(o.base_price!)}</s><Tag color="green">-{disc}%</Tag></>}</>:'Цена после входа'}</strong>{(!role||buyer)&&<Button disabled={buyer&&(cart[o.id]||0)+o.pack>o.stock} onClick={()=>{if(!buyer){setProduct(null);setLogin(true);return;}setQuantity(o.id,(cart[o.id]||0)+o.pack);}}>{cart[o.id]?'В корзине: '+cart[o.id]+' · Добавить':'В корзину'}</Button>}</div></article>;})}</>}</Drawer>
 <Drawer open={basket} onClose={()=>setBasket(false)} title="Корзина" width={510}>{error&&<Alert type="error" message={error}/>}{cartStockIssue&&<Alert type="warning" showIcon message="Часть позиций превышает доступный остаток на складе. Уменьшите количество или удалите их."/>}
 {!lines.length?<Empty description="Корзина пуста"/>:<>{groups.map(id=>{const c=suppliers.find(x=>x.id===id)!;const rows=lines.filter(o=>o.supplier===id);return <article key={id}><h3>{c.name}</h3>{rows.map(o=>{const lack=cart[o.id]>o.stock||o.stock<o.pack;const disc=discountPct(o);return <div className={'cartrow'+(lack?' cartrow-warn':'')} key={o.id}><span>{d?.products.find(p=>p.id===o.product)?.name}{disc>0&&<Tag color="green" style={{marginLeft:6}}>-{disc}%</Tag>}{lack&&<Tag color="error" style={{marginLeft:6}}>{o.stock<o.pack?'Нет в наличии':'Доступно '+o.stock+' уп.'}</Tag>}</span><InputNumber aria-label="Количество" min={0} max={Math.max(o.stock,0)} step={o.pack} value={cart[o.id]} onChange={n=>setQuantity(o.id,n||0)}/><b>{money((o.price||0)*cart[o.id])}</b><Button size="small" type="text" danger aria-label="Удалить из корзины" icon={<DeleteOutlined/>} onClick={()=>setQuantity(o.id,0)}/></div>;})}<p>{sum(rows)<c.minimum?'До минимального заказа '+money(c.minimum-sum(rows)):'Минимальная сумма набрана'}</p><label>Дата доставки <Select aria-label={"Дата доставки "+c.name} options={availableDates[id]} value={chosenDate(id)} onChange={value=>setDates({...dates,[id]:value})}/></label></article>;})}
 {Boolean(d?.addresses?.length)&&<Select aria-label="Сохранённый адрес" placeholder="Сохранённые адреса" onChange={setAddress} options={d?.addresses.map(item=>({value:item.address,label:item.address}))}/>}
 <label>Адрес доставки<Input maxLength={200} value={address} onChange={e=>setAddress(e.target.value)}/></label><label>Комментарий<Input maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><Button block type="primary" loading={busy} disabled={cartStockIssue||!address.trim()||groups.some(id=>!chosenDate(id))||groups.some(id=>sum(lines.filter(o=>o.supplier===id))<(suppliers.find(c=>c.id===id)?.minimum||0))} onClick={()=>void act('checkout',{key:checkoutKey.current,address,note,dates:Object.fromEntries(groups.map(id=>[id,chosenDate(id)])),lines:lines.map(o=>({id:o.id,price:o.price,quantity:cart[o.id]}))},()=>{setCart({});setBasket(false);setView('Заказы');setNotice('Заказы переданы поставщикам');})}>Оформить · {money(sum(lines))}</Button><Button block className="cart-template" onClick={()=>startTemplate(lines.map(offer=>({id:offer.id,quantity:cart[offer.id]})))}>Сохранить корзину как шаблон</Button></>}</Drawer></ConfigProvider>;
}
