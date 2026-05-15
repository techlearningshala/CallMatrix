#!/bin/bash
echo "=== Post Deploy Script ==="

# 1. Set default passwords
cd /var/www/Utkarsh/CallMatrix/ingestion && source venv/bin/activate
python3 -c "
import bcrypt, subprocess
pw = bcrypt.hashpw(b'LearningShala@123', bcrypt.gensalt()).decode()
sql = f\"UPDATE users SET password_hash = '{pw}' WHERE password_hash IS NULL;\"
subprocess.run(['docker', 'exec', '-i', 'callmatrix-db-1', 'psql', '-U', 'callyser', '-d', 'callyser', '-c', sql])
print('Passwords set')
"
deactivate
cd /var/www/Utkarsh/CallMatrix

# 2. Set reporting hierarchy
docker exec -i callmatrix-db-1 psql -U callyser -d callyser -c "
UPDATE users SET reporting_to = 11 WHERE id IN (6,12) AND reporting_to IS NULL;
UPDATE users SET reporting_to = 6 WHERE id IN (7,8,20,21,22) AND reporting_to IS NULL;
"

# 3. Ensure all role permissions exist
docker exec -i callmatrix-db-1 psql -U callyser -d callyser -c "
INSERT INTO role_permissions (role_id, page, can_view, can_export, can_edit, can_view_phone) VALUES
(1,'dashboard',true,true,true,true),(1,'employees',true,true,true,true),(1,'calls',true,true,true,true),(1,'leads',true,true,true,true),(1,'teams',true,true,true,true),(1,'settings',true,true,true,true),
(6,'dashboard',true,true,true,true),(6,'employees',true,true,true,true),(6,'calls',true,true,true,true),(6,'leads',true,true,true,true),(6,'teams',true,true,true,true),(6,'settings',true,true,true,true),
(2,'dashboard',true,true,false,true),(2,'employees',true,true,false,true),(2,'calls',true,true,false,true),(2,'leads',true,true,false,true),(2,'teams',true,false,false,true),(2,'settings',false,false,false,false),
(3,'dashboard',true,false,false,true),(3,'employees',true,true,false,true),(3,'calls',true,true,false,false),(3,'leads',true,false,false,false),(3,'teams',false,false,false,false),(3,'settings',false,false,false,false),
(4,'dashboard',true,false,false,false),(4,'employees',false,false,false,false),(4,'calls',true,false,false,false),(4,'leads',false,false,false,false),(4,'teams',false,false,false,false),(4,'settings',false,false,false,false),
(5,'dashboard',false,false,false,false),(5,'employees',false,false,false,false),(5,'calls',false,false,false,false),(5,'leads',false,false,false,false),(5,'teams',true,false,true,false),(5,'settings',true,false,true,false)
ON CONFLICT (role_id, page) DO NOTHING;
"

echo "=== Done ==="
