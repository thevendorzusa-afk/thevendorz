-- Starting catalog for The Vendorz. Generated from seed-data.json.
-- Run AFTER schema.sql. Purim / Year-round prices are placeholders: edit them in /admin.

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('purim','Purim','Custom stickers and ribbon for your mishloach manot','Stickers and ribbon printed with your name, your shul''s logo, or one of our designs. You approve a proof before we print.',null,'open',true,'pink',1)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Custom Stickers','2.5" round, 12 per sheet','Round stickers for mishloach manot, bags and boxes. Type your text, send your logo, or pick one of our designs.',array['2.5" round stickers, 12 on a sheet','$8 a sheet, or 4 sheets for $25','We send a proof before printing']::text[],'sheet','per_unit',800,1,'{"qty":4,"price_cents":2500}'::jsonb,'12 stickers per sheet',true,'[]'::jsonb,'[]'::jsonb,array['text','upload','template']::text[],'Sticker text',60,'[{"name":"Happy Purim crown","image_url":"assets/img/templates/crown.svg"},{"name":"Purim Sameach mask","image_url":"assets/img/templates/mask.svg"},{"name":"A Freilichen Purim","image_url":"assets/img/templates/classic.svg"}]'::jsonb,true,'Sale: 4 sheets for $25','assets/img/product-stickers.svg?v=2',1),
  ('Custom Ribbon','Printed with your name or message','Ribbon printed with your text or logo, sold by the roll. Pick the color and width.',array['5/8", 1" or 1.5" wide','25, 50 or 100-yard rolls','We send a proof before printing']::text[],'yard','packs',0,1,null::jsonb,'',false,'[{"qty":25,"label":"25-yard roll","price_cents":3000},{"qty":50,"label":"50-yard roll","price_cents":5000},{"qty":100,"label":"100-yard roll","price_cents":9000}]'::jsonb,'[{"key":"width","label":"Width","choices":[{"label":"5/8\"","extra_cents":0},{"label":"1\"","extra_cents":10},{"label":"1.5\"","extra_cents":20}]},{"key":"color","label":"Ribbon color","choices":[{"label":"White","extra_cents":0},{"label":"Gold","extra_cents":0},{"label":"Silver","extra_cents":0},{"label":"Royal blue","extra_cents":0},{"label":"Navy","extra_cents":0},{"label":"Red","extra_cents":0},{"label":"Pink","extra_cents":0},{"label":"Purple","extra_cents":0},{"label":"Black","extra_cents":0}]}]'::jsonb,array['text','upload']::text[],'Ribbon text',40,'[]'::jsonb,true,'','assets/img/product-ribbon.svg?v=2',2)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('events','Year-round events','Goodie bags for bar mitzvahs, school events and camps','Goodie bags for a simcha or an event, any time of year. Tell us the date and how many kids.',null,'open',false,'mint',2)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Event Goodie Bag','For simchas, schools and camps','A full bag for kids'' events, packed and delivered.',array['1 drink','2 snacks','2 brand-packaged candies','1 small prize','Drawstring bag']::text[],'bag','per_unit',1000,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'','assets/img/photo-9041.jpg',1),
  ('Candy Bag','Candy only','A clear bag of candy. Works as a party favor or an add-on.',array['Premium candy mix']::text[],'bag','per_unit',500,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'','assets/img/photo-9048.jpg',2)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('simchat-torah','Simchat Torah','Goodie bags for the kids on Simchat Torah','Peckalach, Classic and Deluxe bags for the whole shul.',null,'coming_soon',false,'sun',3)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Peckalach','The standard bag','',array['1 snack','1 mini snack','1 drink','2 brand-packaged candies']::text[],'bag','per_unit',800,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'Standard','assets/img/photo-9035.jpg',1),
  ('Classic','Goodie bag','',array['1 specialty snack','2 snacks','2 mini snacks','1 drink','3 brand-packaged candies','1 specialty candy','Loose candy & 1 small prize']::text[],'bag','per_unit',2000,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'Most ordered','assets/img/photo-9041.jpg',2),
  ('Deluxe','VIP top tier','',array['2 specialty snacks','3 snacks & 3 mini snacks','1 drink','4 brand-packaged candies','2 specialty candies','1 small prize & 1 big prize','Custom logo drawstring bag']::text[],'bag','per_unit',3000,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'VIP','assets/img/photo-1330.jpg',3)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);
