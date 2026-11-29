import {useState} from 'react';
import {Button,Input,InputNumber,Select,Upload,Alert,Table,Space,Modal,Tag} from 'antd';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {z} from 'zod';
import type {Market, Offer} from './types';
import {money,weekdays} from './types';
import {Categories} from './Operations';

type Act = (path:string,data:unknown,done?:()=>void)=>Promise<void>;
type Edit = {id:number; price:number; stock:number};
type WorkspaceProps = {d:Market; act:Act; busy:boolean};
type PreviewRow = {rowNum:number; id:number; name:string; price:number; stock:number; error?:string};

const csvRowSchema = z.object({
  id: z.coerce.number().int().positive(),
  price: z.coerce.number().int().min(1).max(1000000),
  stock: z.coerce.number().int().min(0).max(1000000),
});

function downloadCsv(rows:Edit[]) {
  const url = URL.createObjectURL(new Blob(['\ufeff',Papa.unparse(rows,{columns:['id','price','stock']})],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ассортимент.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function downloadXlsx(rows:Array<{id:number; name:string; price:number; stock:number}>) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Ассортимент');
  XLSX.writeFile(wb, 'ассортимент.xlsx');
}

function Assortment({offers,productName,act,busy}:{offers:Offer[]; productName:(offer:Offer)=>string; act:Act; busy:boolean}) {
  const [filter,setFilter] = useState('');
  const [edits,setEdits] = useState<Record<number,Edit>>({});
  const [selectedIds,setSelectedIds] = useState<number[]>([]);
  const [lastClickedId,setLastClickedId] = useState<number|null>(null);
  const [massMode,setMassMode] = useState<'pct'|'price'|'stock'>('pct');
  const [massValue,setMassValue] = useState<number>(10);
  const [importError,setImportError] = useState('');
  const [preview,setPreview] = useState<PreviewRow[]|null>(null);
  const visibleOffers = offers.filter(offer=>productName(offer).toLowerCase().includes(filter.trim().toLowerCase()));
  const currentRow = (offer:Offer):Edit => edits[offer.id] ?? {id:offer.id,price:offer.price!,stock:offer.stock};
  const updates = Object.values(edits);

  function applyMassEdit() {
    const targets = selectedIds.length
      ? visibleOffers.filter(o=>selectedIds.includes(o.id))
      : visibleOffers;
    if (!targets.length) return;
    setEdits(previous=>{
      const next = {...previous};
      for (const offer of targets) {
        const cur = next[offer.id] ?? {id:offer.id,price:offer.price!,stock:offer.stock};
        if (massMode === 'pct') {
          const updatedPrice = Math.max(1, Math.min(1000000, Math.round(cur.price * (1 + massValue / 100))));
          next[offer.id] = {...cur, price: updatedPrice};
        } else if (massMode === 'price') {
          next[offer.id] = {...cur, price: Math.max(1, Math.min(1000000, Math.round(massValue)))};
        } else {
          next[offer.id] = {...cur, stock: Math.max(0, Math.min(1000000, Math.round(massValue)))};
        }
      }
      return next;
    });
  }

  async function importCsv(file:File) {
    setImportError('');
    setPreview(null);
    const csv=Papa.parse<Record<string,string>>(await file.text(),{header:true,skipEmptyLines:'greedy'});
    if (csv.errors.length || !['id','price','stock'].every(name=>csv.meta.fields?.includes(name)) || !csv.data.length) {
      setImportError('У CSV должны быть колонки id, price и stock. Возьмите их из выгрузки.');
      return;
    }
    const ownMap = new Map(offers.map(offer=>[offer.id, offer]));
    const seen = new Set<number>();
    const rows:PreviewRow[] = [];
    for (const [index,line] of csv.data.entries()) {
      const parsed = csvRowSchema.safeParse({id:line.id?.trim(), price:line.price?.trim(), stock:line.stock?.trim()});
      const rawId = Number(line.id);
      const offer = ownMap.get(rawId);
      let error:string|undefined;
      if (!parsed.success) {
        error = 'Некорректные числа (id > 0, цена ≥ 1, остаток ≥ 0)';
      } else if (!offer) {
        error = 'Предложение не принадлежит компании';
      } else if (seen.has(parsed.data.id)) {
        error = 'Дубликат id в файле';
      }
      if (parsed.success && !error) seen.add(parsed.data.id);
      rows.push({
        rowNum: index + 2,
        id: parsed.success ? parsed.data.id : (Number.isFinite(rawId) ? rawId : 0),
        name: offer ? productName(offer) : '—',
        price: parsed.success ? parsed.data.price : 0,
        stock: parsed.success ? parsed.data.stock : 0,
        error,
      });
    }
    const hasErrors = rows.some(r=>r.error);
    if (!hasErrors) {
      const incoming = Object.fromEntries(rows.map(r=>[r.id, {id:r.id,price:r.price,stock:r.stock}]));
      setEdits(previous=>({...previous,...incoming}));
      return;
    }
    setPreview(rows);
  }

  return <>
    <div className="heading"><h2>Ассортимент</h2><Input aria-label="Поиск в ассортименте" placeholder="Найти в ассортименте" value={filter} onChange={event=>setFilter(event.target.value)}/></div>
    <div className="filters">
      <Button onClick={()=>downloadCsv(visibleOffers.map(currentRow))}>Экспорт CSV</Button>
      <Button onClick={()=>downloadXlsx(visibleOffers.map(o=>({...currentRow(o),name:productName(o)})))}>Экспорт Excel</Button>
      <Upload accept=".csv,text/csv" showUploadList={false} beforeUpload={file=>{void importCsv(file);return false;}}><Button>Импорт CSV</Button></Upload>
      <Button type="primary" loading={busy} disabled={!updates.length} onClick={()=>void act('offers-batch',{rows:updates},()=>{setEdits({});setSelectedIds([]);})}>Сохранить изменения{updates.length ? ' · '+updates.length : ''}</Button>
    </div>
    <article className="filters" style={{padding:'10px 14px'}}>
      <span>Массовое редактирование ({selectedIds.length ? 'выбрано: '+selectedIds.length : 'все отфильтрованные: '+visibleOffers.length}):</span>
      <Select aria-label="Режим массового редактирования" value={massMode} onChange={setMassMode} options={[
        {value:'pct',label:'Изменить цену на %'},
        {value:'price',label:'Установить цену, ₽'},
        {value:'stock',label:'Установить остаток, уп.'},
      ]}/>
      <InputNumber aria-label="Значение массового редактирования" min={massMode==='pct'?-90:massMode==='price'?1:0} max={1000000} value={massValue} onChange={v=>setMassValue(v??0)}/>
      <Button onClick={applyMassEdit} disabled={!visibleOffers.length}>Применить</Button>
      {Boolean(updates.length) && <Button onClick={()=>setEdits({})}>Сбросить правки</Button>}
    </article>
    {importError&&<Alert type="error" message={importError}/>}
    {preview&&<article>
      <div className="row">
        <strong>Предпросмотр импорта: валидных {preview.filter(r=>!r.error).length}, с ошибками {preview.filter(r=>r.error).length}</strong>
        <Space>
          <Button onClick={()=>setPreview(null)}>Закрыть</Button>
          <Button type="primary" disabled={!preview.some(r=>!r.error)} onClick={()=>{
            const valid=Object.fromEntries(preview.filter(r=>!r.error).map(r=>[r.id,{id:r.id,price:r.price,stock:r.stock}]));
            setEdits(previous=>({...previous,...valid}));
            setPreview(null);
          }}>Загрузить валидные</Button>
        </Space>
      </div>
      <Table size="small" rowKey="rowNum" dataSource={preview} pagination={{pageSize:6}} columns={[
        {title:'Стр.',dataIndex:'rowNum',width:60},
        {title:'ID',dataIndex:'id',width:70},
        {title:'Товар',dataIndex:'name'},
        {title:'Цена',dataIndex:'price',width:80},
        {title:'Остаток',dataIndex:'stock',width:80},
        {title:'Статус',render:(_,r)=>r.error?<Tag color="error">{r.error}</Tag>:<Tag color="green">OK</Tag>},
      ]}/>
    </article>}
    <Table rowKey="id" dataSource={visibleOffers} pagination={{pageSize:12}} scroll={{x:560}}
      rowSelection={{
        selectedRowKeys: selectedIds,
        onChange: keys => setSelectedIds(keys as number[]),
        onSelect: (record, selected, _rows, nativeEvent) => {
          const ev = nativeEvent as unknown as MouseEvent;
          if (ev?.shiftKey && lastClickedId !== null) {
            const ids = visibleOffers.map(o=>o.id);
            const a = ids.indexOf(lastClickedId);
            const b = ids.indexOf(record.id);
            if (a !== -1 && b !== -1) {
              const slice = ids.slice(Math.min(a,b), Math.max(a,b)+1);
              setSelectedIds(prev=>selected ? [...new Set([...prev,...slice])] : prev.filter(id=>!slice.includes(id)));
            }
          }
          setLastClickedId(record.id);
        },
      }}
      columns={[
      {title:'Товар',render:(_,offer)=><span>{productName(offer)}{edits[offer.id]&&<Tag color="blue" style={{marginLeft:8}}>изменено</Tag>}</span>},
      {title:'Цена за упаковку, ₽',render:(_,offer)=><InputNumber aria-label="Цена" min={1} max={1000000} precision={0} value={currentRow(offer).price} onChange={price=>price!==null&&setEdits(previous=>({...previous,[offer.id]:{...currentRow(offer),price}}))}/>},
      {title:'Остаток, уп.',render:(_,offer)=><InputNumber aria-label="Остаток" min={0} max={1000000} precision={0} value={currentRow(offer).stock} onChange={stock=>stock!==null&&setEdits(previous=>({...previous,[offer.id]:{...currentRow(offer),stock}}))}/>},
    ]}/>
  </>;
}

function SupplierSettings({d,act,busy,offers,productName}:WorkspaceProps & {offers:Offer[]; productName:(offer:Offer)=>string}) {
  const company = d.companies.find(item=>item.id===d.user?.company)!;
  const [minimum,setMinimum] = useState(company.minimum);
  const [lead,setLead] = useState(company.lead_days);
  const [description,setDescription] = useState(company.description);
  const [days,setDays] = useState(company.delivery_days);
  const [customer,setCustomer] = useState<number>();
  const [offer,setOffer] = useState<number>();
  const [price,setPrice] = useState(100);
  return <>
    <h2>Условия доставки</h2>
    <article>
      <Input.TextArea aria-label="Описание поставщика" value={description} maxLength={1000} onChange={event=>setDescription(event.target.value)}/>
      <div className="filters">
        <label>Мин. сумма <InputNumber min={0} value={minimum} onChange={n=>setMinimum(n??0)}/></label>
        <label>Срок в днях <InputNumber min={1} max={14} value={lead} onChange={n=>setLead(n??1)}/></label>
        <Select aria-label="Дни доставки" mode="multiple" value={days} onChange={setDays} options={weekdays.map((label,index)=>({label,value:index+1}))}/>
        <Button disabled={busy||!days.length} onClick={()=>void act('supplier-settings',{minimum,lead,description,days})}>Сохранить условия</Button>
      </div>
    </article>
    <h2>Персональные цены</h2>
    <article>
      <div className="filters">
        <Select aria-label="Заведение" placeholder="Заведение" value={customer} onChange={setCustomer} options={d.customers.map(item=>({label:item.name,value:item.id}))}/>
        <Select aria-label="Предложение" showSearch optionFilterProp="label" placeholder="Предложение" value={offer} onChange={setOffer} options={offers.map(item=>({label:productName(item),value:item.id}))}/>
        <InputNumber aria-label="Персональная цена" min={1} value={price} onChange={n=>setPrice(n??1)}/>
        <Button disabled={busy||!offer||!customer} onClick={()=>void act('personal-price',{offer,buyer:customer,price})}>Назначить цену</Button>
      </div>
      {d.prices.map(item=><div className="row" key={item.offer+':'+item.buyer}><span>{d.customers.find(customer=>customer.id===item.buyer)?.name} · {productName(offers.find(offer=>offer.id===item.offer)!)} · {money(item.price)}</span><Button disabled={busy} onClick={()=>void act('personal-price',{offer:item.offer,buyer:item.buyer,remove:true})}>Удалить</Button></div>)}
    </article>
  </>;
}

export function Workspace({d,act,busy}:WorkspaceProps) {
  const [title,setTitle] = useState('');
  const [category,setCategory] = useState(1);
  const [price,setPrice] = useState(100);
  const [stock,setStock] = useState(20);
  const platform = d.user?.role==='platform';
  const [historyFilter,setHistoryFilter] = useState('');
  const filteredHistory = d.history.filter(row=>row.name.toLowerCase().includes(historyFilter.trim().toLowerCase()));
  const [moderation,setModeration] = useState<{id:number;decision:'reject'|'link'}>();
  const [reason,setReason] = useState('');
  const [target,setTarget] = useState<number>();
  function openModeration(id:number,decision:'reject'|'link') {
    setReason('');setTarget(undefined);setModeration({id,decision});
  }
  const drafts = d.products.filter(product=>!product.approved);
  const offers = d.offers.filter(offer=>offer.supplier===d.user?.company);
  const productName = (offer:Offer|undefined)=>d.products.find(product=>product.id===offer?.product)?.name ?? 'Предложение';
  return <section>
    <h1>{platform?'Управление порталом':'Кабинет поставщика'}</h1>
    <div className="stats">
      <article><small>Заказов в работе</small><h2>{d.orders.filter(order=>['new','confirmed','packing','shipping'].includes(order.status)).length}</h2></article>
      <article><small>Доставлено на сумму</small><h2>{money(d.orders.filter(order=>order.status==='delivered').flatMap(order=>order.items).reduce((sum,item)=>sum+item.price*item.quantity,0))}</h2></article>
    </div>
    {platform ? <>
      <h2>Модерация карточек</h2>
      {!drafts.filter(product=>!product.rejection).length&&<p>Все заявки обработаны.</p>}
      {drafts.filter(product=>!product.rejection).map(product=><article className="row" key={product.id}>
        {product.name}<Space wrap>
          <Button disabled={busy} onClick={()=>openModeration(product.id,'link')}>Связать с карточкой</Button>
          <Button disabled={busy} onClick={()=>openModeration(product.id,'reject')}>Отклонить</Button>
          <Button type="primary" disabled={busy} onClick={()=>void act('moderate',{id:product.id})}>Одобрить</Button>
        </Space>
      </article>)}
      <Modal open={!!moderation} title={moderation?.decision==='reject'?'Причина отклонения':'Существующая карточка'} onCancel={()=>setModeration(undefined)} okText="Применить" cancelText="Отмена"
        okButtonProps={{loading:busy,disabled:moderation?.decision==='reject'?!reason.trim():!target}}
        onOk={()=>void act('moderate',{...moderation,reason,target},()=>setModeration(undefined))}>
        {moderation?.decision==='reject'
          ? <Input.TextArea aria-label="Причина отклонения" value={reason} maxLength={300} onChange={event=>setReason(event.target.value)}/>
          : <Select aria-label="Существующая карточка" style={{width:'100%'}} value={target} onChange={setTarget} showSearch optionFilterProp="label"
              options={d.products.filter(product=>product.approved).map(product=>({value:product.id,label:product.name}))}/>}
      </Modal>
      <Categories market={d} {...{act,busy}}/>
      <h2>Участники</h2>
      {d.companies.map(company=><article className="row" key={company.id}>
        <span>{company.name} · {company.kind==='supplier'?'Поставщик':'Заведение'}{company.state==='pending'?' · Заявка '+company.registration:''}</span>
        <Button disabled={busy} onClick={()=>void act('company',{id:company.id,active:!company.active})}>{company.active?'Приостановить':company.state==='pending'?'Одобрить заявку':'Активировать'}</Button>
      </article>)}
    </> : <>
      <h2>Новая карточка</h2>
      <form className="filters" onSubmit={event=>{event.preventDefault();void act('draft',{name:title,category,price,stock,unit:'уп'},()=>setTitle(''));}}>
        <Input required maxLength={200} aria-label="Название" placeholder="Название и фасовка" value={title} onChange={event=>setTitle(event.target.value)}/>
        <Select aria-label="Категория" value={category} onChange={setCategory} options={d.categories.map(item=>({value:item.id,label:item.name}))}/>
        <Space wrap>
          <label>Цена <InputNumber value={price} min={1} onChange={n=>setPrice(n??1)}/></label>
          <label>Остаток <InputNumber value={stock} min={0} onChange={n=>setStock(n??0)}/></label>
          <Button htmlType="submit" disabled={busy}>На модерацию</Button>
        </Space>
      </form>
      {drafts.map(product=><p key={product.id}>{product.name} · {product.rejection||'На проверке'}</p>)}
      <Assortment {...{offers,productName,act,busy}}/>
      <div className="heading"><h2>История ассортимента</h2><Input aria-label="Поиск в истории" placeholder="Фильтр по товару" value={historyFilter} onChange={e=>setHistoryFilter(e.target.value)}/></div>
      <Table rowKey="id" dataSource={filteredHistory} pagination={{pageSize:8}} scroll={{x:570}} columns={[
        {title:'Товар',dataIndex:'name'},
        {title:'Цена',render:(_,row)=>money(row.price_before)+' → '+money(row.price_after)},
        {title:'Остаток',render:(_,row)=>row.stock_before+' → '+row.stock_after},
        {title:'Время',render:(_,row)=>new Date(row.created).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})},
      ]}/>
      {d.user?.role==='supplier_admin'&&<SupplierSettings {...{d,act,busy,offers,productName}}/>}
    </>}
  </section>;
}
