create index phrases_by_user on public.phrases(user_id);
create index remembered_by_user_language on public.card_memory(user_id,target_language) where remembered;
create index audio_cleanup_by_user_ready on public.audio_cleanup(user_id,ready_at);
