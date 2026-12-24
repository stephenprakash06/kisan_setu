-- Guard: exactly these functions in the public schema may be called from the browser.
-- If you add a function, revoke execute from public and anon, grant it deliberately, and add it here.
begin;
set local search_path = public, extensions;
select plan(2);

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname collate "C"), array[]::text[])
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')),
  array['app_role','company_is_active','health','is_active_profile','is_admin','my_company_id','search_farmers'],
  'visitors can call only the health check and the small access helpers');

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname collate "C"), array[]::text[])
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('authenticated', p.oid, 'execute')),
  array['admin_dashboard_stats','admin_decide_verification','admin_get_contact','admin_list_conversations','admin_list_offers','admin_list_orders','admin_list_reports','admin_list_users','admin_mark_document_deleted','admin_read_conversation','admin_remove_avatar','admin_remove_job','admin_remove_product','admin_resolve_report','admin_revoke_verification','admin_set_account_status','admin_undeleted_documents','admin_verification_queue','app_role','apply_to_job','company_is_active','get_my_profile','health','is_active_profile','is_admin','list_company_applications','list_company_invitations','list_my_applications','list_my_conversations','list_my_invitations','list_my_offers','list_my_orders','mark_conversation_read','my_company_id','request_verification','respond_to_application','respond_to_invitation','respond_to_offer','search_farmers','send_invitation','set_application_status','start_conversation','start_conversation_about_job','submit_offer','update_order_status','withdraw_invitation'],
  'logged-in users can call only the listed functions');

select * from finish();
rollback;
