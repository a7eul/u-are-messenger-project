export const UserShape = {
  user_id: 'number',
  username: 'string',
  first_name: 'string',
  last_name: 'string',
  email: 'string',
  avatar_url: 'string | null',
  about: 'string | null',
  last_seen: 'string | null',
};

export const ChatShape = {
  chat_id: 'number',
  title: 'string',
  type: 'private | group',
  avatar_url: 'string | null',
  description: 'string | null',
  created_by: 'number',
  created_at: 'string',
  last_message: 'MessageShape | null',
  unread_count: 'number',
};

export const MessageShape = {
  message_id: 'number',
  chat_id: 'number',
  sender_id: 'number',
  reply_to_id: 'number | null',
  content: 'string',
  created_at: 'string',
  is_deleted: 'boolean',
  sender: 'UserShape',
  reply_to: 'MessageShape | null',
  attachments: 'AttachmentShape[]',
};

export const AttachmentShape = {
  attachment_id: 'number',
  message_id: 'number',
  file_url: 'string',
  file_name: 'string',
  file_size: 'number',
};