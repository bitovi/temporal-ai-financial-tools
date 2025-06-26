CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
	id SERIAL PRIMARY KEY,
	company_name VARCHAR(255) NOT NULL,
	year INT NOT NULL,
	document_type VARCHAR(10) NOT NULL,
	document_id VARCHAR(80) NOT NULL,
	content TEXT NOT NULL,
	embedding vector(1536)
);
