-- Run after the guest order request migration on a ZEEMARK database.
do $$
begin
  if has_function_privilege('anon',
    'public.create_guest_order_request(text,text,text,text,jsonb,text,jsonb)', 'EXECUTE')
    or has_function_privilege('authenticated',
    'public.create_guest_order_request(text,text,text,text,jsonb,text,jsonb)', 'EXECUTE') then
    raise exception 'FAIL: browser roles can execute the privileged guest order function';
  end if;

  if not has_function_privilege('service_role',
    'public.create_guest_order_request(text,text,text,text,jsonb,text,jsonb)', 'EXECUTE') then
    raise exception 'FAIL: server service role cannot execute the guest order function';
  end if;
end;
$$;
