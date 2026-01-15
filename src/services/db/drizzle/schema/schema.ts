import { integer, pgTable, serial, varchar, timestamp, text, decimal, boolean, jsonb } from "drizzle-orm/pg-core";

// Users table
export const users = pgTable('users', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Categories table
export const categories = pgTable('categories', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Products table
export const products = pgTable('products', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    price: decimal('price', { precision: 10, scale: 2 }).notNull(),
    authorId: integer('author_id').notNull().references(() => users.id, {
        onDelete: 'cascade',
        onUpdate: 'no action',
    }),
    categoryId: integer('category_id').notNull().references(() => categories.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Inventory table
export const inventory = pgTable('inventory', {
    id: serial('id').primaryKey(),
    productId: integer('product_id').notNull().references(() => products.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
    }).unique(),
    quantity: integer('quantity').notNull().default(0),
    reservedQuantity: integer('reserved_quantity').notNull().default(0),
    reorderLevel: integer('reorder_level').notNull().default(10),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Settings table
export const settings = pgTable('settings', {
    id: serial('id').primaryKey(),
    key: varchar('key', { length: 255 }).notNull().unique(),
    value: text('value'),
    type: varchar('type', { length: 50 }).notNull().default('string'), // string, number, boolean, json
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Config table
export const config = pgTable('config', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    value: jsonb('value').notNull(),
    environment: varchar('environment', { length: 50 }).notNull().default('development'), // development, staging, production
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});