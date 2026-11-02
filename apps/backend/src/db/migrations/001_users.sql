CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    short_name VARCHAR(50) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    mobile VARCHAR(10) NOT NULL UNIQUE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('consultant', 'admin')),
    designation VARCHAR(255) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_color VARCHAR(50) NOT NULL,
    backup_user_id UUID REFERENCES users(id),
    on_leave_from DATE,
    on_leave_to DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
