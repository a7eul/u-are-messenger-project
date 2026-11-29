from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from typing import List
from database import get_db
from models import User, Chat, ChatMember, Message
from schemas import MessageCreate, MessageResponse
from auth import get_current_user

router = APIRouter(prefix="/chats/{chat_id}/messages", tags=["messages"])

@router.post("", response_model=MessageResponse)
async def send_message(
    chat_id: int,
    data: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not data.content.strip():
        raise HTTPException(status_code=400, detail="Сообщение не может быть пустым")
    
    membership = await db.execute(
        select(ChatMember.member_id).where(
            ChatMember.chat_id == chat_id,
            ChatMember.user_id == current_user.user_id
        )
    )
    if not membership.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Вы не являетесь участником этого чата")
    
    chat = await db.get(Chat, chat_id)
    if not chat:
        raise HTTPException(status_code=404, detail="Чат не найден")
    
    if data.reply_to_id:
        reply_msg = await db.get(Message, data.reply_to_id)
        if not reply_msg or reply_msg.chat_id != chat_id:
            raise HTTPException(status_code=400, detail="Сообщение для ответа не найдено в этом чате")
    
    new_message = Message(
        chat_id=chat_id,
        sender_id=current_user.user_id,
        content=data.content,
        reply_to_id=data.reply_to_id
    )
    db.add(new_message)
    await db.commit()
    await db.refresh(new_message)
    
    return MessageResponse(
        message_id=new_message.message_id,
        chat_id=new_message.chat_id,
        sender_id=new_message.sender_id,
        sender_name=current_user.username,
        content=new_message.content,
        reply_to_id=new_message.reply_to_id,
        created_at=new_message.created_at,
        is_deleted=new_message.is_deleted
    )

@router.get("", response_model=List[MessageResponse])
async def get_messages(
    chat_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100)
):
    membership = await db.execute(
        select(ChatMember.member_id).where(
            ChatMember.chat_id == chat_id,
            ChatMember.user_id == current_user.user_id
        )
    )
    if not membership.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Вы не являетесь участником этого чата")
    
    result = await db.execute(
        select(Message)
        .where(Message.chat_id == chat_id, Message.is_deleted == False)
        .order_by(desc(Message.created_at))
        .offset(offset)
        .limit(limit)
    )
    messages = result.scalars().all()
    
    response = []
    for msg in messages:
        sender = await db.get(User, msg.sender_id)
        response.append(MessageResponse(
            message_id=msg.message_id,
            chat_id=msg.chat_id,
            sender_id=msg.sender_id,
            sender_name=sender.username if sender else "Unknown",
            content=msg.content,
            reply_to_id=msg.reply_to_id,
            created_at=msg.created_at,
            is_deleted=msg.is_deleted
        ))
    
    return response