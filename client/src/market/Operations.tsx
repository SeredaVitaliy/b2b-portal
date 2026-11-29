import {useState} from 'react';
import {Button,Input,Modal,Popconfirm,Select,Space,Tree} from 'antd';
import type {DataNode} from 'antd/es/tree';
import {DeleteOutlined} from '@ant-design/icons';
import type {Market,Order} from './types';

type Act = (path:string,data:unknown,onSuccess?:()=>void)=>Promise<void>;
type Controls = {act:Act;busy:boolean};

export function Enrollment({open,onClose,act,busy}:Controls & {open:boolean;onClose:()=>void}) {
  const [kind,setKind]=useState('supplier');
  const [name,setName]=useState('');
  const [registration,setRegistration]=useState('');
  return <Modal open={open} onCancel={onClose} okText="Отправить заявку" cancelText="Отмена"
    title="Подключение компании" confirmLoading={busy}
    okButtonProps={{disabled:!name.trim()||!/^0\d{9}$/.test(registration)}}
    onOk={()=>void act('enroll',{kind,name,registration},()=>{setName('');setRegistration('');onClose();})}>
    <p>Укажите вымышленные данные. Код заявки состоит из десяти цифр и начинается с нуля.</p>
    <Space direction="vertical" style={{width:'100%'}}>
      <Select aria-label="Тип компании" value={kind} onChange={setKind} options={[{value:'supplier',label:'Поставщик'},{value:'buyer',label:'Заведение'}]}/>
      <Input aria-label="Название компании" placeholder="Название компании" maxLength={100} value={name} onChange={event=>setName(event.target.value)}/>
      <Input aria-label="Код заявки" placeholder="Демонстрационный код" inputMode="numeric" maxLength={10} value={registration} onChange={event=>setRegistration(event.target.value)}/>
    </Space>
  </Modal>;
}

export function Categories({market,act,busy}:Controls & {market:Market}) {
  const [name,setName]=useState('');
  const [parent,setParent]=useState<number>();
  function buildNodes(parentId:number|null):DataNode[] {
    return market.categories.filter(item=>item.parent===parentId).map(item=>({
      key: item.id,
      title: <span style={{display:'inline-flex',alignItems:'center',gap:8}}>
        <span>{item.name}</span>
        <Popconfirm title="Удалить категорию?" okText="Удалить" cancelText="Нет" onConfirm={()=>void act('category-delete',{id:item.id})}>
          <Button size="small" type="text" danger aria-label={'Удалить категорию '+item.name} icon={<DeleteOutlined/>} onClick={e=>e.stopPropagation()}/>
        </Popconfirm>
      </span>,
      children: buildNodes(item.id),
    }));
  }
  const treeData = buildNodes(null);
  return <>
    <h2>Категории</h2>
    <p><small>Перетаскивайте категории мышью для изменения иерархии.</small></p>
    {Boolean(treeData.length)&&<Tree draggable blockNode defaultExpandAll treeData={treeData}
      onDrop={info=>{
        const dragId = Number(info.dragNode.key);
        const dropId = Number(info.node.key);
        const newParent = info.dropToGap ? (market.categories.find(c=>c.id===dropId)?.parent??null) : dropId;
        if (dragId !== newParent) void act('category-move',{id:dragId,parent:newParent});
      }}
    />}
    <form className="filters" onSubmit={event=>{event.preventDefault();void act('category',{name,parent},()=>{setName('');setParent(undefined);});}}>
      <Input required aria-label="Название категории" placeholder="Название категории" maxLength={80} value={name} onChange={event=>setName(event.target.value)}/>
      <Select allowClear aria-label="Родительская категория" placeholder="Верхний уровень" value={parent} onChange={setParent} options={market.categories.map(item=>({label:item.name,value:item.id}))}/>
      <Button htmlType="submit" disabled={busy||!name.trim()}>Создать категорию</Button>
    </form>
  </>;
}

const authorName:Record<string,string>={buyer:'Закупщик',supplier:'Поставщик',platform:'Менеджер площадки'};

export function OrderDiscussion({order,act,busy}:Controls & {order:Order}) {
  const [message,setMessage]=useState('');
  return <details>
    <summary>Обсуждение заказа{order.comments?.length ? ' · '+order.comments.length : ''}</summary>
    {order.comments?.map(comment=><p key={comment.id}><strong>{authorName[comment.author]}</strong> {comment.message}</p>)}
    <form className="filters" onSubmit={event=>{event.preventDefault();void act('order-comment',{id:order.id,message},()=>setMessage(''));}}>
      <Input aria-label="Сообщение к заказу" value={message} maxLength={500} onChange={event=>setMessage(event.target.value)}/>
      <Button htmlType="submit" disabled={busy||!message.trim()}>Отправить сообщение</Button>
    </form>
  </details>;
}
