-- Жаңа рөл: IT бөлімінің басшысы (техникалық әкімші).
-- Жеке файлда: Postgres жаңа enum мәнін сол транзакцияда қолдануға рұқсат бермейді.
alter type public.store_role add value if not exists 'IT_HEAD';
