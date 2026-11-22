-- Cinquième univers : REFIT Van (vans, fourgons aménagés, camping-cars).
-- À appliquer AVANT de publier le code qui propose « van » dans les formulaires.
-- Ajout d'une valeur à l'enum existant : sans effet sur les lignes déjà enregistrées.
alter type public.univers add value if not exists 'van';
