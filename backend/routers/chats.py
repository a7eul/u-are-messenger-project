from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from typing import List
from database import get_db
from models import User, Chat, ChatMember, Message
from schemas import ChatResponse, ChatPrivateCreate, ChatGroupCreate, LastMessage
from auth import get_current_user

router = APIRouter(prefix="/chats", tags=["chats"])

@router.get("", response_model=List[ChatResponse])
async def get_chats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ChatMember.chat_id).where(ChatMember.user_id == current_user.user_id)
    )
    chat_ids = [row[0] for row in result.fetchall()]
    
    if not chat_ids:
        return []
    
    chats_result = await db.execute(select(Chat).where(Chat.chat_id.in_(chat_ids)))
    chats_list = chats_result.scalars().all()
    
    members_result = await db.execute(
        select(ChatMember.chat_id, func.count(ChatMember.member_id))
        .where(ChatMember.chat_id.in_(chat_ids))
        .group_by(ChatMember.chat_id)
    )
    members_count = {row[0]: row[1] for row in members_result.fetchall()}
    
    last_msgs_result = await db.execute(
        select(Message)
        .where(Message.chat_id.in_(chat_ids), Message.is_deleted == False)
        .order_by(Message.chat_id, desc(Message.created_at))
    )
    last_msgs = {}
    for msg in last_msgs_result.scalars().all():
        if msg.chat_id not in last_msgs:
            last_msgs[msg.chat_id] = msg
    
    sender_ids = [msg.sender_id for msg in last_msgs.values() if msg.sender_id]
    senders_result = await db.execute(select(User).where(User.user_id.in_(sender_ids)))
    senders = {u.user_id: u for u in senders_result.scalars().all()}
    
    other_members_result = await db.execute(
        select(ChatMember.chat_id, ChatMember.user_id)
        .where(
            ChatMember.chat_id.in_(chat_ids),
            ChatMember.user_id != current_user.user_id
        )
    )
    other_user_ids = {}
    for chat_id, user_id in other_members_result.fetchall():
        if chat_id not in other_user_ids:
            other_user_ids[chat_id] = user_id
    
    other_users_result = await db.execute(
        select(User).where(User.user_id.in_(other_user_ids.values()))
    )
    other_users = {u.user_id: u for u in other_users_result.scalars().all()}
    
    chats = []
    for chat in chats_list:
        last_msg = last_msgs.get(chat.chat_id)
        last_message = None
        if last_msg:
            sender = senders.get(last_msg.sender_id)
            last_message = LastMessage(
                content=last_msg.content,
                created_at=last_msg.created_at,
                sender_name=sender.username if sender else "Unknown"
            )
        
        display_title = chat.title
        if chat.type == "private":
            other_id = other_user_ids.get(chat.chat_id)
            if other_id:
                other_user = other_users.get(other_id)
                if other_user:
                    display_title = f"{other_user.first_name} {other_user.last_name or ''}".strip()
        
        chats.append(ChatResponse(
            chat_id=chat.chat_id,
            type=chat.type,
            title=display_title,
            avatar_url=chat.avatar_url,
            last_message=last_message,
            participants_count=members_count.get(chat.chat_id, 0),
            created_at=chat.created_at,
        ))
    
    chats.sort(key=lambda c: c.created_at, reverse=True)
    
    return chats

@router.post("/private", response_model=ChatResponse)
async def create_private_chat(
    data: ChatPrivateCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(User).where(User.username == data.username))
    other_user = result.scalar_one_or_none()
    
    if not other_user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    
    if other_user.user_id == current_user.user_id:
        raise HTTPException(status_code=400, detail="Нельзя создать чат с самим собой")
    
    existing = await db.execute(
        select(ChatMember.chat_id).where(
            ChatMember.user_id.in_([current_user.user_id, other_user.user_id])
        )
    )
    common_chat_ids = [row[0] for row in existing.fetchall()]
    
    for chat_id in common_chat_ids:
        chat = await db.get(Chat, chat_id)
        if chat.type == "private":
            members = await db.execute(
                select(ChatMember.user_id).where(ChatMember.chat_id == chat_id)
            )
            member_ids = [row[0] for row in members.fetchall()]
            if set(member_ids) == {current_user.user_id, other_user.user_id}:
                return ChatResponse(
                    chat_id=chat.chat_id,
                    type="private",
                    title=f"{other_user.first_name} {other_user.last_name or ''}".strip(),
                    avatar_url=None,
                    last_message=None,
                    participants_count=2
                )
    
    new_chat = Chat(type="private", created_by=current_user.user_id)
    db.add(new_chat)
    await db.flush()
    
    db.add(ChatMember(chat_id=new_chat.chat_id, user_id=current_user.user_id))
    db.add(ChatMember(chat_id=new_chat.chat_id, user_id=other_user.user_id))
    await db.refresh(new_chat)
    
    return ChatResponse(
        chat_id=new_chat.chat_id,
        type="private",
        title=f"{other_user.first_name} {other_user.last_name or ''}".strip(),
        avatar_url=None,
        last_message=None,
        participants_count=2
    )

@router.post("/group", response_model=ChatResponse)
async def create_group_chat(
    data: ChatGroupCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not data.title.strip():
        raise HTTPException(status_code=400, detail="Название группы не может быть пустым")
    
    new_chat = Chat(
        type="group",
        title=data.title,
        created_by=current_user.user_id
    )
    db.add(new_chat)
    await db.flush()
    
    db.add(ChatMember(chat_id=new_chat.chat_id, user_id=current_user.user_id))
    
    for user_id in data.user_ids:
        if user_id == current_user.user_id:
            continue
        user = await db.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail=f"Пользователь с id {user_id} не найден")
        db.add(ChatMember(chat_id=new_chat.chat_id, user_id=user_id))
    
    await db.refresh(new_chat)
    
    participants_count = len(data.user_ids) + 1
    
    return ChatResponse(
        chat_id=new_chat.chat_id,
        type="group",
        title=new_chat.title,
        avatar_url=new_chat.avatar_url,
        last_message=None,
        participants_count=participants_count
    )

@router.get("/{chat_id}/participants")
async def get_chat_participants(
    chat_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    membership = await db.execute(
        select(ChatMember).where(
            ChatMember.chat_id == chat_id,
            ChatMember.user_id == current_user.user_id
        )
    )
    if not membership.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Вы не являетесь участником этого чата")
    
    result = await db.execute(
        select(User, ChatMember.joined_at)
        .join(ChatMember, ChatMember.user_id == User.user_id)
        .where(ChatMember.chat_id == chat_id)
    )
    rows = result.all()
    
    return [
        {
            "user_id": u.user_id,
            "username": u.username,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "email": u.email,
            "birth_date": u.birth_date,
            "about": u.about,
            "avatar_url": u.avatar_url,
            "joined_at": joined,
        }
        for u, joined in rows
    ]