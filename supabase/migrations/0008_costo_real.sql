-- El costo real lo conocen Financiero y Datos, pero el presupuesto lo edita Eventos: esta función permite
-- registrar SOLO el costo real (no toca presupuesto, viáticos ni estimado).
create or replace function registrar_costo_real(p_hito uuid, p_valor numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if mi_rol() not in ('admin','lider_eventos','datos','financiero') then
    raise exception 'Tu rol no registra el costo real';
  end if;
  if p_valor is not null and p_valor < 0 then raise exception 'El costo real no puede ser negativo'; end if;
  if not exists (select 1 from hitos where id = p_hito) then raise exception 'El hito no existe'; end if;
  update presupuestos set costo_real = p_valor where hito_id = p_hito;
end $$;
revoke execute on function registrar_costo_real(uuid, numeric) from public, anon;
