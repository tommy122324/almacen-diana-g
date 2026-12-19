-- Ejecutar COMPLETO en Supabase > SQL Editor. No toca datos: solo cambia QUIÉN puede consultar la meta pública.
-- Fase 7r: el link de la meta ya no consulta la base de datos desde el navegador.
-- Solo el servidor de la app (con la llave de servicio) puede llamar meta_publica.
-- REQUISITO: SUPABASE_SERVICE_ROLE_KEY configurada en Vercel (la misma que usa Ajustes > Usuarios).
-- ============================================================
revoke execute on function public.meta_publica(text) from public;
revoke execute on function public.meta_publica(text) from anon;
revoke execute on function public.meta_publica(text) from authenticated;
grant execute on function public.meta_publica(text) to service_role;

notify pgrst, 'reload schema';
