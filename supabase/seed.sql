-- Starting catalog for The Vendorz. Generated from seed-data.json.
-- Run AFTER schema.sql. Purim / Year-round prices are placeholders: edit them in /admin.

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('purim','Purim','Custom stickers & ribbons for your mishloach manot.','Put your name, your logo, or one of our designs on every package. Custom stickers and ribbons, printed for you and delivered in Brooklyn or shipped anywhere in the US.','2027-03-12'::date,'open',true,'pink',1)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Custom Stickers','Your text, logo or our design','Glossy custom stickers for mishloach manot, bags and boxes. We''ll send you a proof before printing.',array['Your text, your logo, or one of our designs','Glossy, waterproof finish','Proof sent before printing']::text[],'sticker','packs',0,1,'[{"qty":50,"label":"50 stickers","price_cents":2500},{"qty":100,"label":"100 stickers","price_cents":4000},{"qty":250,"label":"250 stickers","price_cents":8500}]'::jsonb,'[{"key":"size","label":"Size & shape","choices":[{"label":"2\" round","extra_cents":0},{"label":"3\" round","extra_cents":10},{"label":"2\" × 3\" rectangle","extra_cents":5}]}]'::jsonb,array['text','upload','template']::text[],'Sticker text',60,'[{"name":"Happy Purim crown","image_url":"assets/img/templates/crown.svg"},{"name":"Purim Sameach mask","image_url":"assets/img/templates/mask.svg"},{"name":"A Freilichen Purim","image_url":"assets/img/templates/classic.svg"}]'::jsonb,true,'New for Purim','assets/img/product-stickers.svg',1),
  ('Custom Ribbon','Printed with your name','Satin ribbon printed with your message, sold by the roll. Tie it on any mishloach manot. Proof sent before printing.',array['Printed satin ribbon','Your text or logo','Proof sent before printing']::text[],'yard','packs',0,1,'[{"qty":25,"label":"25-yard roll","price_cents":3000},{"qty":50,"label":"50-yard roll","price_cents":5000},{"qty":100,"label":"100-yard roll","price_cents":9000}]'::jsonb,'[{"key":"width","label":"Width","choices":[{"label":"5/8\"","extra_cents":0},{"label":"1\"","extra_cents":10},{"label":"1.5\"","extra_cents":20}]},{"key":"color","label":"Ribbon color","choices":[{"label":"White","extra_cents":0},{"label":"Gold","extra_cents":0},{"label":"Silver","extra_cents":0},{"label":"Royal blue","extra_cents":0},{"label":"Navy","extra_cents":0},{"label":"Red","extra_cents":0},{"label":"Pink","extra_cents":0},{"label":"Purple","extra_cents":0},{"label":"Black","extra_cents":0}]}]'::jsonb,array['text','upload']::text[],'Ribbon text',40,'[]'::jsonb,true,'','assets/img/product-ribbon.svg',2)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('events','Year-round events','Bar mitzvahs, school events, camps and more.','Goodie bags for any simcha or event, any time of year. Tell us the date and we''ll have them there.',null,'open',false,'mint',2)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Event Goodie Bag','For simchas, schools and camps','A full goodie bag sized for kids'' events.',array['1 drink','2 snacks','2 brand-packaged candies','1 small prize','Drawstring bag']::text[],'bag','per_unit',1000,50,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'','assets/img/photo-9041.jpg',1),
  ('Candy Bag','Premium candy mix','A clear bag of premium candy. Great as a party favor or add-on.',array['Premium candy mix']::text[],'bag','per_unit',500,50,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'','assets/img/photo-9048.jpg',2)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('simchat-torah','Simchat Torah','Goodie bags for every kid dancing with the Torah.','Our original season. Peckalach, Classic and Deluxe bags packed for the whole shul.',null,'coming_soon',false,'sun',3)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Peckalach','The standard bag','',array['1 snack','1 mini snack','1 drink','2 brand-packaged candies']::text[],'bag','per_unit',800,50,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'Standard','assets/img/photo-9035.jpg',1),
  ('Classic','Goodie bag','',array['1 specialty snack','2 snacks','2 mini snacks','1 drink','3 brand-packaged candies','1 specialty candy','Loose candy & 1 small prize']::text[],'bag','per_unit',2000,50,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'Most ordered','assets/img/photo-9041.jpg',2),
  ('Deluxe','VIP top tier','',array['2 specialty snacks','3 snacks & 3 mini snacks','1 drink','4 brand-packaged candies','2 specialty candies','1 small prize & 1 big prize','Custom logo drawstring bag']::text[],'bag','per_unit',3000,50,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'VIP','assets/img/photo-1330.jpg',3)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);
