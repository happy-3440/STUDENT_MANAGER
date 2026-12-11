create table if not exists public.student_workspace (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value text,
  primary key (user_id, key)
);
alter table public.student_workspace enable row level security;
create policy "Students read their own workspace" on public.student_workspace
for select to authenticated using (user_id = auth.uid());
grant select on public.student_workspace to authenticated;

create or replace function public.save_student_workspace(p_key text, p_before text, p_value text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_value text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if length(p_key)>120 or length(p_value)>1000000 then raise exception 'Data too large'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':' || p_key, 0));
  select value into current_value from public.student_workspace where user_id=auth.uid() and key=p_key;
  if current_value is distinct from p_before then
    return jsonb_build_object('conflict',true,'current',current_value);
  end if;
  insert into public.student_workspace(user_id,key,value) values(auth.uid(),p_key,p_value)
    on conflict(user_id,key) do update set value=excluded.value;
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.save_student_workspace(text,text,text) from public, anon;
grant execute on function public.save_student_workspace(text,text,text) to authenticated;
