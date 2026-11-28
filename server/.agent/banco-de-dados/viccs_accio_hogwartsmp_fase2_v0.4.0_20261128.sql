-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: 127.0.0.1    Database: hogwartsmp
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `hogwartsmp`
--

-- Criação segura do schema para importação direta no HeidiSQL / VPS (tabelas são recriadas individualmente abaixo)
CREATE DATABASE /*!32312 IF NOT EXISTS*/ `hogwartsmp` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;

USE `hogwartsmp`;

--
-- Table structure for table `hmp_account_groups`
--

DROP TABLE IF EXISTS `hmp_account_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_account_groups` (
  `account_id` bigint(20) unsigned NOT NULL,
  `group_key` varchar(64) NOT NULL,
  `grade` int(11) NOT NULL DEFAULT 0,
  `metadata_json` longtext DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`account_id`,`group_key`),
  CONSTRAINT `fk_hmp_account_groups_account` FOREIGN KEY (`account_id`) REFERENCES `hmp_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_account_groups`
--

LOCK TABLES `hmp_account_groups` WRITE;
/*!40000 ALTER TABLE `hmp_account_groups` DISABLE KEYS */;
INSERT INTO `hmp_account_groups` VALUES (1,'admin',3,NULL,'2026-11-26 23:58:59');
/*!40000 ALTER TABLE `hmp_account_groups` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_account_identities`
--

DROP TABLE IF EXISTS `hmp_account_identities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_account_identities` (
  `provider` varchar(64) NOT NULL,
  `subject` varchar(191) NOT NULL,
  `account_id` bigint(20) unsigned NOT NULL,
  `trust_level` varchar(16) NOT NULL DEFAULT 'asserted',
  `first_seen_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `last_seen_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`provider`,`subject`),
  KEY `idx_hmp_identities_account` (`account_id`),
  CONSTRAINT `fk_hmp_identities_account` FOREIGN KEY (`account_id`) REFERENCES `hmp_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_account_identities`
--

LOCK TABLES `hmp_account_identities` WRITE;
/*!40000 ALTER TABLE `hmp_account_identities` DISABLE KEYS */;
INSERT INTO `hmp_account_identities` VALUES ('accio-supabase','181406123390271488',1,'verified','2026-11-28 11:30:44','2026-11-28 12:43:42'),('client-discord','181406123390271488',1,'asserted','2026-11-25 20:25:56','2026-11-25 20:25:56'),('client-hardware','1883312855',1,'asserted','2026-11-25 20:25:56','2026-11-25 20:25:56'),('client-steam','76561198101024227',1,'asserted','2026-11-25 20:25:56','2026-11-28 12:42:53');
/*!40000 ALTER TABLE `hmp_account_identities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_account_metadata`
--

DROP TABLE IF EXISTS `hmp_account_metadata`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_account_metadata` (
  `account_id` bigint(20) unsigned NOT NULL,
  `meta_key` varchar(64) NOT NULL,
  `value_json` longtext NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`account_id`,`meta_key`),
  CONSTRAINT `fk_hmp_account_metadata_account` FOREIGN KEY (`account_id`) REFERENCES `hmp_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_account_metadata`
--

LOCK TABLES `hmp_account_metadata` WRITE;
/*!40000 ALTER TABLE `hmp_account_metadata` DISABLE KEYS */;
INSERT INTO `hmp_account_metadata` VALUES (1,'hmp-characters:last','8','2026-11-28 12:43:43');
/*!40000 ALTER TABLE `hmp_account_metadata` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_accounts`
--

DROP TABLE IF EXISTS `hmp_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_accounts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `display_name` varchar(80) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `last_seen_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_accounts`
--

LOCK TABLES `hmp_accounts` WRITE;
/*!40000 ALTER TABLE `hmp_accounts` DISABLE KEYS */;
INSERT INTO `hmp_accounts` VALUES (1,'viccs','2026-11-25 20:25:56','2026-11-28 12:49:10');
/*!40000 ALTER TABLE `hmp_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_admin_audit`
--

DROP TABLE IF EXISTS `hmp_admin_audit`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_admin_audit` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor_account_id` bigint(20) unsigned DEFAULT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `actor_player_id` bigint(20) DEFAULT NULL,
  `action` varchar(64) NOT NULL,
  `target_account_id` bigint(20) unsigned DEFAULT NULL,
  `target_character_id` bigint(20) unsigned DEFAULT NULL,
  `target_player_id` bigint(20) DEFAULT NULL,
  `reason` varchar(500) NOT NULL,
  `metadata_json` longtext DEFAULT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `error` varchar(500) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `completed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_hmp_admin_audit_target` (`target_account_id`,`created_at`),
  KEY `idx_hmp_admin_audit_actor` (`actor_account_id`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_admin_audit`
--

LOCK TABLES `hmp_admin_audit` WRITE;
/*!40000 ALTER TABLE `hmp_admin_audit` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_admin_audit` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_admin_bans`
--

DROP TABLE IF EXISTS `hmp_admin_bans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_admin_bans` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_id` bigint(20) unsigned NOT NULL,
  `provider` varchar(64) NOT NULL,
  `subject` varchar(191) NOT NULL,
  `trust` varchar(32) NOT NULL,
  `actor_account_id` bigint(20) unsigned DEFAULT NULL,
  `reason` varchar(500) NOT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `revoked_at` timestamp NULL DEFAULT NULL,
  `revoked_by_account_id` bigint(20) unsigned DEFAULT NULL,
  `revoke_reason` varchar(500) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  KEY `idx_hmp_admin_ban_account` (`account_id`,`revoked_at`,`expires_at`),
  KEY `idx_hmp_admin_ban_principal` (`provider`,`subject`,`revoked_at`,`expires_at`),
  CONSTRAINT `fk_hmp_admin_ban_account` FOREIGN KEY (`account_id`) REFERENCES `hmp_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_admin_bans`
--

LOCK TABLES `hmp_admin_bans` WRITE;
/*!40000 ALTER TABLE `hmp_admin_bans` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_admin_bans` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_admin_warnings`
--

DROP TABLE IF EXISTS `hmp_admin_warnings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_admin_warnings` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_id` bigint(20) unsigned NOT NULL,
  `actor_account_id` bigint(20) unsigned DEFAULT NULL,
  `reason` varchar(500) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_hmp_admin_warning_account` (`account_id`,`created_at`),
  CONSTRAINT `fk_hmp_admin_warning_account` FOREIGN KEY (`account_id`) REFERENCES `hmp_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_admin_warnings`
--

LOCK TABLES `hmp_admin_warnings` WRITE;
/*!40000 ALTER TABLE `hmp_admin_warnings` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_admin_warnings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_bank_accounts`
--

DROP TABLE IF EXISTS `hmp_bank_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_bank_accounts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_type` varchar(16) NOT NULL,
  `character_id` bigint(20) unsigned DEFAULT NULL,
  `organization_id` varchar(64) DEFAULT NULL,
  `label` varchar(80) NOT NULL,
  `currency_id` varchar(64) NOT NULL,
  `balance` bigint(20) unsigned NOT NULL DEFAULT 0,
  `status` varchar(16) NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_bank_personal` (`account_type`,`character_id`,`currency_id`),
  UNIQUE KEY `uq_hmp_bank_organization` (`account_type`,`organization_id`,`currency_id`),
  KEY `idx_hmp_bank_accounts_character` (`character_id`),
  KEY `idx_hmp_bank_accounts_organization` (`organization_id`),
  CONSTRAINT `fk_hmp_bank_account_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=38 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_bank_accounts`
--

LOCK TABLES `hmp_bank_accounts` WRITE;
/*!40000 ALTER TABLE `hmp_bank_accounts` DISABLE KEYS */;
INSERT INTO `hmp_bank_accounts` VALUES (1,'personal',5,NULL,'Conta de ONE TWO','galleons',0,'active','2026-11-27 19:14:32','2026-11-27 19:14:32'),(9,'personal',6,NULL,'Conta de ADM ADM','galleons',0,'active','2026-11-27 19:52:50','2026-11-27 19:52:50'),(27,'personal',7,NULL,'Conta de Yester Alastair','galleons',0,'active','2026-11-28 11:31:50','2026-11-28 11:31:50'),(32,'personal',8,NULL,'Conta de Pioneiro Da Pionaria','galleons',0,'active','2026-11-28 12:45:18','2026-11-28 12:45:18');
/*!40000 ALTER TABLE `hmp_bank_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_bank_transactions`
--

DROP TABLE IF EXISTS `hmp_bank_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_bank_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reference_id` varchar(96) NOT NULL,
  `transaction_type` varchar(16) NOT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `from_account_id` bigint(20) unsigned DEFAULT NULL,
  `to_account_id` bigint(20) unsigned DEFAULT NULL,
  `currency_id` varchar(64) NOT NULL,
  `amount` bigint(20) unsigned NOT NULL,
  `memo` varchar(120) NOT NULL DEFAULT '',
  `metadata_json` longtext DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `error_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `applied_at` timestamp NULL DEFAULT NULL,
  `completed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_bank_transaction_reference` (`reference_id`),
  KEY `idx_hmp_bank_transactions_actor` (`actor_character_id`,`created_at`),
  KEY `idx_hmp_bank_transactions_from` (`from_account_id`,`created_at`),
  KEY `idx_hmp_bank_transactions_to` (`to_account_id`,`created_at`),
  CONSTRAINT `fk_hmp_bank_transaction_actor` FOREIGN KEY (`actor_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_bank_transaction_from` FOREIGN KEY (`from_account_id`) REFERENCES `hmp_bank_accounts` (`id`),
  CONSTRAINT `fk_hmp_bank_transaction_to` FOREIGN KEY (`to_account_id`) REFERENCES `hmp_bank_accounts` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_bank_transactions`
--

LOCK TABLES `hmp_bank_transactions` WRITE;
/*!40000 ALTER TABLE `hmp_bank_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_bank_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_beast_bags`
--

DROP TABLE IF EXISTS `hmp_beast_bags`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_beast_bags` (
  `character_id` bigint(20) unsigned NOT NULL,
  `beasts_json` longtext NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`),
  CONSTRAINT `fk_hmp_beast_bags_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_beast_bags`
--

LOCK TABLES `hmp_beast_bags` WRITE;
/*!40000 ALTER TABLE `hmp_beast_bags` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_beast_bags` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_business`
--

DROP TABLE IF EXISTS `hmp_business`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_business` (
  `id` varchar(24) NOT NULL,
  `job_id` varchar(64) NOT NULL,
  `label` varchar(80) NOT NULL,
  `currency_id` varchar(64) NOT NULL DEFAULT 'galleons',
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_hmp_business_job` (`job_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_business`
--

LOCK TABLES `hmp_business` WRITE;
/*!40000 ALTER TABLE `hmp_business` DISABLE KEYS */;
INSERT INTO `hmp_business` VALUES ('pippins','pippins','J. Pippin\'s Potions','galleons',1,'2026-11-25 19:51:44','2026-11-25 19:51:44');
/*!40000 ALTER TABLE `hmp_business` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_business_audit`
--

DROP TABLE IF EXISTS `hmp_business_audit`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_business_audit` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `business_id` varchar(24) NOT NULL,
  `shop_id` varchar(24) DEFAULT NULL,
  `offer_id` varchar(64) DEFAULT NULL,
  `action` varchar(32) NOT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `before_json` text DEFAULT NULL,
  `after_json` text DEFAULT NULL,
  `reason` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_hmp_business_audit_business` (`business_id`,`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_business_audit`
--

LOCK TABLES `hmp_business_audit` WRITE;
/*!40000 ALTER TABLE `hmp_business_audit` DISABLE KEYS */;
INSERT INTO `hmp_business_audit` VALUES (1,'pippins',NULL,NULL,'business.create',NULL,NULL,'{\"id\":\"pippins\",\"jobId\":\"pippins\",\"label\":\"J. Pippin\'s Potions\",\"currency\":\"galleons\",\"enabled\":true}','Declared in data/hmp-business.json','2026-11-25 19:51:44'),(2,'pippins','hogsmeade',NULL,'shop.add',NULL,NULL,'{\"label\":\"J. Pippin\'s Potions\",\"position\":{\"x\":387146.8,\"y\":-513882.3,\"z\":-83219.8},\"staffing\":\"always\"}','Declared in data/hmp-business.json','2026-11-25 19:51:45'),(3,'pippins','hogsmeade','wiggenweld','offer.add',NULL,NULL,'{\"id\":\"wiggenweld\",\"item\":\"native:wiggenweld_potion\",\"buyPrice\":25,\"buybackRatio\":0.4,\"maxQuantity\":6,\"unlimited\":false,\"enabled\":true,\"stock\":12}','Declared in data/hmp-business.json','2026-11-25 19:51:45'),(4,'pippins','hogsmeade','edurus','offer.add',NULL,NULL,'{\"id\":\"edurus\",\"item\":\"native:edurus_potion\",\"buyPrice\":40,\"buybackRatio\":null,\"maxQuantity\":3,\"unlimited\":true,\"enabled\":true}','Declared in data/hmp-business.json','2026-11-25 19:51:45'),(5,'pippins','hogsmeade','horklump','offer.add',NULL,NULL,'{\"id\":\"horklump\",\"item\":\"native:horklump_juice\",\"buyPrice\":5,\"buybackRatio\":null,\"maxQuantity\":10,\"unlimited\":false,\"enabled\":true,\"stock\":30}','Declared in data/hmp-business.json','2026-11-25 19:51:45');
/*!40000 ALTER TABLE `hmp_business_audit` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_business_offer`
--

DROP TABLE IF EXISTS `hmp_business_offer`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_business_offer` (
  `business_id` varchar(24) NOT NULL,
  `shop_id` varchar(24) NOT NULL,
  `id` varchar(64) NOT NULL,
  `item_name` varchar(64) NOT NULL,
  `label` varchar(80) DEFAULT NULL,
  `buy_price` int(10) unsigned DEFAULT NULL,
  `sell_price` int(10) unsigned DEFAULT NULL,
  `buyback_ratio` decimal(4,3) DEFAULT NULL,
  `max_quantity` int(10) unsigned NOT NULL DEFAULT 99,
  `unlimited` tinyint(1) NOT NULL DEFAULT 0,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`business_id`,`shop_id`,`id`),
  CONSTRAINT `fk_hmp_business_offer_shop` FOREIGN KEY (`business_id`, `shop_id`) REFERENCES `hmp_business_shop` (`business_id`, `id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_business_offer`
--

LOCK TABLES `hmp_business_offer` WRITE;
/*!40000 ALTER TABLE `hmp_business_offer` DISABLE KEYS */;
INSERT INTO `hmp_business_offer` VALUES ('pippins','hogsmeade','edurus','native:edurus_potion',NULL,40,NULL,NULL,3,1,1,'2026-11-25 19:51:45','2026-11-25 19:51:45'),('pippins','hogsmeade','horklump','native:horklump_juice',NULL,5,NULL,NULL,10,0,1,'2026-11-25 19:51:45','2026-11-25 19:51:45'),('pippins','hogsmeade','wiggenweld','native:wiggenweld_potion',NULL,25,NULL,0.400,6,0,1,'2026-11-25 19:51:45','2026-11-25 19:51:45');
/*!40000 ALTER TABLE `hmp_business_offer` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_business_shop`
--

DROP TABLE IF EXISTS `hmp_business_shop`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_business_shop` (
  `business_id` varchar(24) NOT NULL,
  `id` varchar(24) NOT NULL,
  `label` varchar(80) NOT NULL,
  `description` varchar(180) NOT NULL DEFAULT '',
  `position_x` double NOT NULL,
  `position_y` double NOT NULL,
  `position_z` double NOT NULL,
  `area_id` varchar(128) DEFAULT NULL,
  `region_id` varchar(128) DEFAULT NULL,
  `radius` int(10) unsigned NOT NULL DEFAULT 300,
  `staff_radius` int(10) unsigned NOT NULL DEFAULT 1000,
  `duty_x` double DEFAULT NULL,
  `duty_y` double DEFAULT NULL,
  `duty_z` double DEFAULT NULL,
  `vendor_character_id` varchar(64) DEFAULT NULL,
  `vendor_yaw` double DEFAULT NULL,
  `vendor_label` varchar(80) DEFAULT NULL,
  `staffing` varchar(8) NOT NULL DEFAULT 'always',
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`business_id`,`id`),
  CONSTRAINT `fk_hmp_business_shop_business` FOREIGN KEY (`business_id`) REFERENCES `hmp_business` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_business_shop`
--

LOCK TABLES `hmp_business_shop` WRITE;
/*!40000 ALTER TABLE `hmp_business_shop` DISABLE KEYS */;
INSERT INTO `hmp_business_shop` VALUES ('pippins','hogsmeade','J. Pippin\'s Potions','Potions and ingredients on the Hogsmeade high street.',387146.8,-513882.3,-83219.8,'Overland',NULL,300,1000,NULL,NULL,NULL,'PercivalPippin',30,NULL,'always',1,'2026-11-25 19:51:44','2026-11-25 19:51:44');
/*!40000 ALTER TABLE `hmp_business_shop` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_character_groups`
--

DROP TABLE IF EXISTS `hmp_character_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_character_groups` (
  `character_id` bigint(20) unsigned NOT NULL,
  `group_key` varchar(64) NOT NULL,
  `grade` int(11) NOT NULL DEFAULT 0,
  `metadata_json` longtext DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`,`group_key`),
  CONSTRAINT `fk_hmp_character_groups_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_character_groups`
--

LOCK TABLES `hmp_character_groups` WRITE;
/*!40000 ALTER TABLE `hmp_character_groups` DISABLE KEYS */;
INSERT INTO `hmp_character_groups` VALUES (2,'house:gryffindor',0,'{\"source\":\"hmp-houses\",\"house\":\"gryffindor\"}','2026-11-27 00:05:43'),(3,'house:gryffindor',0,'{\"source\":\"hmp-houses\",\"house\":\"gryffindor\"}','2026-11-27 00:36:37'),(4,'house:gryffindor',0,'{\"source\":\"hmp-houses\",\"house\":\"gryffindor\"}','2026-11-27 01:37:25'),(6,'house:ravenclaw',0,'{\"source\":\"hmp-houses\",\"house\":\"ravenclaw\"}','2026-11-27 19:53:03'),(7,'house:slytherin',0,'{\"source\":\"hmp-houses\",\"house\":\"slytherin\"}','2026-11-28 11:31:26'),(8,'house:hufflepuff',0,'{\"source\":\"hmp-houses\",\"house\":\"hufflepuff\"}','2026-11-28 12:44:23');
/*!40000 ALTER TABLE `hmp_character_groups` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_character_metadata`
--

DROP TABLE IF EXISTS `hmp_character_metadata`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_character_metadata` (
  `character_id` bigint(20) unsigned NOT NULL,
  `meta_key` varchar(64) NOT NULL,
  `value_json` longtext NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`,`meta_key`),
  CONSTRAINT `fk_hmp_character_metadata_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_character_metadata`
--

LOCK TABLES `hmp_character_metadata` WRITE;
/*!40000 ALTER TABLE `hmp_character_metadata` DISABLE KEYS */;
INSERT INTO `hmp_character_metadata` VALUES (1,'hmp-spawn:last-location','{\"x\":366980.25,\"y\":-460540.25,\"z\":-82609.5,\"yaw\":169.72023010253906,\"areaId\":\"Overland\",\"regionId\":\"Hogwarts\",\"destinationId\":null}','2026-11-25 20:36:17'),(1,'look','{\"faceGear\":\"GA_Face_005\",\"facialHair\":\"M_Facial_zBase_Ollie\",\"facialHairColor\":\"#bf6117\",\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"female\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"Paulo\",\"last\":\"DEV\"},\"presets\":{\"browColour\":\"EyebrowColorFemale026\",\"browShape\":\"EyebrowFemale009\",\"eyeColour\":\"EyeColorFemale015\",\"faceShape\":\"FaceFemale013\",\"hairColour\":\"HairColorFemale031\",\"hairStyle\":\"HairFemale040\",\"marking0\":\"MarkingFemale000g\",\"marking1\":\"MarkingFemale001d\",\"marking2\":\"MarkingFemale002f\",\"skin\":\"SkinColorFemale009\"},\"pronoun\":\"witch\",\"version\":7,\"voice\":{\"pitch\":0,\"tone\":1}}','2026-11-25 20:28:52'),(2,'hmp-spawn:last-location','{\"x\":367347.75,\"y\":-459143,\"z\":-82509.75,\"yaw\":-106.51321411132812,\"areaId\":\"Overland\",\"regionId\":\"Hogwarts\",\"destinationId\":null}','2026-11-27 00:09:10'),(2,'hmp-spells:loadout-assignments','{\"version\":2,\"assignments\":[[\"native:Incendio\",\"native:Accio\",\"native:Levioso\",\"native:Lumos\"],[null,null,null,null],[null,null,null,null],[null,null,null,null]]}','2026-11-27 00:03:04'),(2,'look','{\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"male\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"Dev\",\"last\":\"Two\"},\"presets\":{\"browColour\":\"EyebrowColorMale018\",\"browShape\":\"EyebrowMale015\",\"eyeColour\":\"EyeColorMale008\",\"faceShape\":\"FaceMale005\",\"hairColour\":\"HairColorMale007\",\"hairStyle\":\"HairMale019\",\"marking0\":\"MarkingMale000d\",\"marking1\":\"MarkingMale001f\",\"marking2\":\"MarkingMale002a\",\"marking3\":\"MarkingMale003a\",\"skin\":\"SkinColorMale009\"},\"pronoun\":\"witch\",\"version\":7,\"voice\":{\"pitch\":-1,\"tone\":1}}','2026-11-27 00:02:01'),(3,'hmp-spawn:last-location','{\"x\":367341.5,\"y\":-461149.75,\"z\":-82609.5,\"yaw\":79.34845733642578,\"areaId\":\"Overland\",\"regionId\":\"Hogwarts\",\"destinationId\":null}','2026-11-27 00:41:31'),(3,'look','{\"faceGear\":\"GA_Face_006\",\"facialHair\":\"M_Facial_AugustusHill\",\"facialHairColor\":\"#3b2a1e\",\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"male\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"DEV\",\"last\":\"Dev\"},\"presets\":{\"browColour\":\"EyebrowColorMale009\",\"browShape\":\"EyebrowMale013\",\"eyeColour\":\"EyeColorMale019\",\"faceShape\":\"FaceMale012\",\"hairColour\":\"HairColorMale008\",\"hairStyle\":\"HairMale035\",\"marking0\":\"MarkingMale000d\",\"marking1\":\"MarkingMale001h\",\"marking2\":\"MarkingMale002g\",\"marking3\":\"MarkingMale003a\",\"skin\":\"SkinColorMale002\"},\"pronoun\":\"witch\",\"version\":7,\"voice\":{\"pitch\":1,\"tone\":0}}','2026-11-27 00:34:48'),(4,'hmp-spawn:last-location','{\"x\":367117.25,\"y\":-460783.75,\"z\":-82610,\"yaw\":-108.7045669555664,\"areaId\":\"Overland\",\"regionId\":\"Hogwarts\",\"destinationId\":null}','2026-11-27 01:38:47'),(4,'look','{\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"male\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"DEV\",\"last\":\"DEV\"},\"presets\":{\"browColour\":\"EyebrowColorMale007\",\"browShape\":\"EyebrowMale004\",\"eyeColour\":\"EyeColorMale008\",\"faceShape\":\"FaceMale001\",\"hairColour\":\"HairColorMale007\",\"hairStyle\":\"HairMale001\",\"marking0\":\"MarkingMale000d\",\"marking1\":\"MarkingMale001a\",\"marking2\":\"MarkingMale002a\",\"marking3\":\"MarkingMale003a\",\"skin\":\"SkinColorMale001\"},\"pronoun\":\"witch\",\"version\":7,\"voice\":{\"pitch\":0,\"tone\":0}}','2026-11-27 01:36:04'),(5,'hmp-spawn:last-location','{\"x\":366805.75,\"y\":-461493.25,\"z\":-82609.5,\"yaw\":-121.83590698242188,\"areaId\":\"Overland\",\"regionId\":\"Hogwarts\",\"destinationId\":null}','2026-11-27 19:14:50'),(5,'look','{\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"male\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"ONE\",\"last\":\"TWO\"},\"presets\":{\"browColour\":\"EyebrowColorMale007\",\"browShape\":\"EyebrowMale004\",\"eyeColour\":\"EyeColorMale008\",\"faceShape\":\"FaceMale001\",\"hairColour\":\"HairColorMale023\",\"hairStyle\":\"HairMale001\",\"marking0\":\"MarkingMale000d\",\"marking1\":\"MarkingMale001a\",\"marking2\":\"MarkingMale002a\",\"marking3\":\"MarkingMale003a\",\"skin\":\"SkinColorMale001\"},\"pronoun\":\"wizard\",\"version\":7,\"voice\":{\"pitch\":0,\"tone\":1}}','2026-11-27 19:13:48'),(6,'hmp-spawn:last-location','{\"x\":368998.75,\"y\":-449853.25,\"z\":-81909.75,\"yaw\":-96.92160034179688,\"areaId\":\"Overland\",\"regionId\":\"HOG_GreatHall\",\"destinationId\":null}','2026-11-27 19:56:48'),(6,'look','{\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"female\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"ADM\",\"last\":\"ADM\"},\"presets\":{\"browColour\":\"EyebrowColorFemale001\",\"browShape\":\"EyebrowFemale013\",\"eyeColour\":\"EyeColorFemale001\",\"faceShape\":\"FaceFemale010\",\"hairColour\":\"HairColorFemale001\",\"hairStyle\":\"HairFemale010\",\"marking0\":\"MarkingFemale000h\",\"marking1\":\"MarkingFemale001h\",\"marking2\":\"MarkingFemale002a\",\"skin\":\"SkinColorFemale008\"},\"pronoun\":\"witch\",\"version\":7,\"voice\":{\"pitch\":0,\"tone\":1}}','2026-11-27 19:52:19'),(7,'hmp-spawn:last-location','{\"x\":369172.75,\"y\":-451512.25,\"z\":-81909.75,\"yaw\":150.59744262695312,\"areaId\":\"Overland\",\"regionId\":\"HOG_GreatHall\",\"destinationId\":null}','2026-11-28 11:33:41'),(7,'look','{\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"male\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"Yester\",\"last\":\"Alastair\"},\"presets\":{\"browColour\":\"EyebrowColorMale021\",\"browShape\":\"EyebrowMale015\",\"eyeColour\":\"EyeColorMale008\",\"faceShape\":\"FaceMale001\",\"hairColour\":\"HairColorMale007\",\"hairStyle\":\"HairMale001\",\"marking0\":\"MarkingMale000h\",\"marking1\":\"MarkingMale001j\",\"marking2\":\"MarkingMale002i\",\"marking3\":\"MarkingMale003a\",\"skin\":\"SkinColorMale001\"},\"pronoun\":\"wizard\",\"version\":7,\"voice\":{\"pitch\":0,\"tone\":1}}','2026-11-28 11:30:44'),(8,'hmp-spawn:last-location','{\"x\":368673.5,\"y\":-451357.5,\"z\":-81909.75,\"yaw\":-101.3595199584961,\"areaId\":\"Overland\",\"regionId\":\"HOG_GreatHall\",\"destinationId\":null}','2026-11-28 12:49:10'),(8,'look','{\"faceGear\":\"GA_Face_006\",\"facialHair\":\"M_Facial_zBase_Ollie\",\"facialHairColor\":\"#6e6a66\",\"format\":\"arcanemp-look\",\"gear\":[\"GA_Back_014\",\"GA_Outfit_002\"],\"gender\":\"male\",\"hood\":false,\"house\":\"Unaffiliated\",\"name\":{\"first\":\"Pioneiro\",\"last\":\"Da Pionaria\"},\"presets\":{\"browColour\":\"EyebrowColorMale032\",\"browShape\":\"EyebrowMale014\",\"eyeColour\":\"EyeColorMale018\",\"faceShape\":\"FaceMale005\",\"hairColour\":\"HairColorMale015\",\"hairStyle\":\"HairMale035\",\"marking0\":\"MarkingMale000g\",\"marking1\":\"MarkingMale001h\",\"marking2\":\"MarkingMale002g\",\"marking3\":\"MarkingMale003a\",\"skin\":\"SkinColorMale020\"},\"pronoun\":\"wizard\",\"version\":7,\"voice\":{\"pitch\":0,\"tone\":1}}','2026-11-28 12:43:42');
/*!40000 ALTER TABLE `hmp_character_metadata` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_characters`
--

DROP TABLE IF EXISTS `hmp_characters`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_characters` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_id` bigint(20) unsigned NOT NULL,
  `slot` smallint(5) unsigned NOT NULL,
  `name` varchar(80) NOT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'active',
  `active_slot` smallint(5) unsigned GENERATED ALWAYS AS (case when `status` = 'active' then `slot` else NULL end) STORED,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_characters_active_slot` (`account_id`,`active_slot`),
  KEY `idx_hmp_characters_account_status` (`account_id`,`status`),
  CONSTRAINT `fk_hmp_characters_account` FOREIGN KEY (`account_id`) REFERENCES `hmp_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_characters`
--

LOCK TABLES `hmp_characters` WRITE;
/*!40000 ALTER TABLE `hmp_characters` DISABLE KEYS */;
INSERT INTO `hmp_characters` VALUES (1,1,1,'Paulo DEV','deleted',NULL,'2026-11-25 20:28:52','2026-11-27 00:34:14','2026-11-27 00:34:14'),(2,1,2,'Dev Two','deleted',NULL,'2026-11-27 00:02:01','2026-11-27 00:34:16','2026-11-27 00:34:16'),(3,1,1,'DEV Dev','deleted',NULL,'2026-11-27 00:34:48','2026-11-27 01:35:24','2026-11-27 01:35:24'),(4,1,1,'DEV DEV','deleted',NULL,'2026-11-27 01:36:04','2026-11-27 19:13:38','2026-11-27 19:13:38'),(5,1,1,'ONE TWO','deleted',NULL,'2026-11-27 19:13:48','2026-11-28 03:07:01','2026-11-28 03:07:01'),(6,1,2,'ADM ADM','deleted',NULL,'2026-11-27 19:52:19','2026-11-28 03:07:02','2026-11-28 03:07:02'),(7,1,1,'Yester Alastair','deleted',NULL,'2026-11-28 11:30:43','2026-11-28 12:43:13','2026-11-28 12:43:13'),(8,1,1,'Pioneiro Da Pionaria','active',1,'2026-11-28 12:43:42','2026-11-28 12:43:42',NULL);
/*!40000 ALTER TABLE `hmp_characters` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_emote_aliases`
--

DROP TABLE IF EXISTS `hmp_emote_aliases`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_emote_aliases` (
  `alias_name` varchar(24) NOT NULL,
  `asset_path` varchar(256) DEFAULT NULL,
  `emote_kind` enum('pose','ability') NOT NULL DEFAULT 'pose',
  `ability_channel` enum('FullBody','PartialBody') NOT NULL DEFAULT 'FullBody',
  `hidden` tinyint(1) NOT NULL DEFAULT 0,
  `updated_by_account_id` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`alias_name`),
  KEY `idx_hmp_emote_alias_path` (`asset_path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_emote_aliases`
--

LOCK TABLES `hmp_emote_aliases` WRITE;
/*!40000 ALTER TABLE `hmp_emote_aliases` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_emote_aliases` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_house_membership_audit`
--

DROP TABLE IF EXISTS `hmp_house_membership_audit`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_house_membership_audit` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `character_id` bigint(20) unsigned NOT NULL,
  `from_house_id` varchar(16) DEFAULT NULL,
  `to_house_id` varchar(16) DEFAULT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `reason_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_hmp_house_membership_audit_character` (`character_id`,`id`),
  KEY `fk_hmp_house_membership_audit_actor` (`actor_character_id`),
  CONSTRAINT `fk_hmp_house_membership_audit_actor` FOREIGN KEY (`actor_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_house_membership_audit_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_house_membership_audit`
--

LOCK TABLES `hmp_house_membership_audit` WRITE;
/*!40000 ALTER TABLE `hmp_house_membership_audit` DISABLE KEYS */;
INSERT INTO `hmp_house_membership_audit` VALUES (1,2,NULL,'gryffindor',2,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-27 00:05:43'),(2,3,NULL,'gryffindor',3,'viccs-sorting','Cerimônia do Chapéu Seletor (Hatstall)','2026-11-27 00:36:37'),(3,4,NULL,'gryffindor',4,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-27 01:37:25'),(4,6,NULL,'ravenclaw',6,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-27 19:53:03'),(5,7,NULL,'slytherin',7,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-28 11:31:26'),(6,8,NULL,'hufflepuff',8,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-28 12:44:23');
/*!40000 ALTER TABLE `hmp_house_membership_audit` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_house_memberships`
--

DROP TABLE IF EXISTS `hmp_house_memberships`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_house_memberships` (
  `character_id` bigint(20) unsigned NOT NULL,
  `house_id` varchar(16) NOT NULL,
  `assigned_by_character_id` bigint(20) unsigned DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `reason_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`),
  KEY `idx_hmp_house_memberships_house` (`house_id`,`character_id`),
  KEY `fk_hmp_house_membership_actor` (`assigned_by_character_id`),
  CONSTRAINT `fk_hmp_house_membership_actor` FOREIGN KEY (`assigned_by_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_house_membership_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_house_memberships`
--

LOCK TABLES `hmp_house_memberships` WRITE;
/*!40000 ALTER TABLE `hmp_house_memberships` DISABLE KEYS */;
INSERT INTO `hmp_house_memberships` VALUES (2,'gryffindor',2,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-27 00:05:43','2026-11-27 00:05:43'),(3,'gryffindor',3,'viccs-sorting','Cerimônia do Chapéu Seletor (Hatstall)','2026-11-27 00:36:37','2026-11-27 00:36:37'),(4,'gryffindor',4,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-27 01:37:25','2026-11-27 01:37:25'),(6,'ravenclaw',6,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-27 19:53:03','2026-11-27 19:53:03'),(7,'slytherin',7,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-28 11:31:26','2026-11-28 11:31:26'),(8,'hufflepuff',8,'viccs-sorting','Cerimônia do Chapéu Seletor','2026-11-28 12:44:23','2026-11-28 12:44:23');
/*!40000 ALTER TABLE `hmp_house_memberships` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_house_point_transactions`
--

DROP TABLE IF EXISTS `hmp_house_point_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_house_point_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reference_id` varchar(96) NOT NULL,
  `house_id` varchar(16) NOT NULL,
  `amount` bigint(20) NOT NULL,
  `balance_after` bigint(20) DEFAULT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `reason_text` varchar(191) NOT NULL DEFAULT '',
  `metadata_json` longtext DEFAULT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `error_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `completed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_house_points_reference` (`reference_id`),
  KEY `idx_hmp_house_points_house` (`house_id`,`id`),
  KEY `idx_hmp_house_points_status` (`status`,`id`),
  KEY `fk_hmp_house_points_actor` (`actor_character_id`),
  CONSTRAINT `fk_hmp_house_points_actor` FOREIGN KEY (`actor_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_house_points_standing` FOREIGN KEY (`house_id`) REFERENCES `hmp_house_standings` (`house_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_house_point_transactions`
--

LOCK TABLES `hmp_house_point_transactions` WRITE;
/*!40000 ALTER TABLE `hmp_house_point_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_house_point_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_house_standings`
--

DROP TABLE IF EXISTS `hmp_house_standings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_house_standings` (
  `house_id` varchar(16) NOT NULL,
  `points` bigint(20) NOT NULL DEFAULT 0,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`house_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_house_standings`
--

LOCK TABLES `hmp_house_standings` WRITE;
/*!40000 ALTER TABLE `hmp_house_standings` DISABLE KEYS */;
INSERT INTO `hmp_house_standings` VALUES ('gryffindor',0,'2026-11-25 19:51:41'),('hufflepuff',0,'2026-11-25 19:51:41'),('ravenclaw',0,'2026-11-25 19:51:41'),('slytherin',0,'2026-11-25 19:51:41');
/*!40000 ALTER TABLE `hmp_house_standings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_inventory_containers`
--

DROP TABLE IF EXISTS `hmp_inventory_containers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_inventory_containers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `container_key` varchar(191) NOT NULL,
  `owner_character_id` bigint(20) unsigned DEFAULT NULL,
  `label` varchar(80) NOT NULL,
  `slots` smallint(5) unsigned NOT NULL,
  `max_weight` decimal(12,3) NOT NULL,
  `metadata_json` longtext DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_inventory_container_key` (`container_key`),
  KEY `idx_hmp_inventory_character` (`owner_character_id`),
  CONSTRAINT `fk_hmp_inventory_character` FOREIGN KEY (`owner_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=57 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_inventory_containers`
--

LOCK TABLES `hmp_inventory_containers` WRITE;
/*!40000 ALTER TABLE `hmp_inventory_containers` DISABLE KEYS */;
INSERT INTO `hmp_inventory_containers` VALUES (1,'character:1',1,'Inventory',36,60.000,'{\"kind\":\"character\"}','2026-11-25 20:28:52','2026-11-25 20:28:52'),(3,'character:2',2,'Inventory',36,60.000,'{\"kind\":\"character\"}','2026-11-27 00:02:01','2026-11-27 00:02:01'),(5,'character:3',3,'Inventory',36,60.000,'{\"kind\":\"character\"}','2026-11-27 00:34:48','2026-11-27 00:34:48'),(9,'character:4',4,'Inventário',36,60.000,'{\"kind\":\"character\"}','2026-11-27 01:36:04','2026-11-27 01:36:04'),(12,'character:5',5,'Inventário',36,60.000,'{\"kind\":\"character\"}','2026-11-27 19:13:48','2026-11-27 19:13:48'),(22,'character:6',6,'Inventário',36,60.000,'{\"kind\":\"character\"}','2026-11-27 19:52:19','2026-11-27 19:52:19'),(42,'character:7',7,'Inventário',36,60.000,'{\"kind\":\"character\"}','2026-11-28 11:30:44','2026-11-28 11:30:44'),(49,'character:8',8,'Inventário',36,60.000,'{\"kind\":\"character\"}','2026-11-28 12:43:43','2026-11-28 12:43:43');
/*!40000 ALTER TABLE `hmp_inventory_containers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_inventory_items`
--

DROP TABLE IF EXISTS `hmp_inventory_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_inventory_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `container_id` bigint(20) unsigned NOT NULL,
  `slot` smallint(5) unsigned NOT NULL,
  `item_name` varchar(64) NOT NULL,
  `amount` int(10) unsigned NOT NULL,
  `metadata_json` longtext DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_inventory_slot` (`container_id`,`slot`),
  KEY `idx_hmp_inventory_item` (`container_id`,`item_name`),
  CONSTRAINT `fk_hmp_inventory_item_container` FOREIGN KEY (`container_id`) REFERENCES `hmp_inventory_containers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_inventory_items`
--

LOCK TABLES `hmp_inventory_items` WRITE;
/*!40000 ALTER TABLE `hmp_inventory_items` DISABLE KEYS */;
INSERT INTO `hmp_inventory_items` VALUES (1,1,1,'sealed_letter',1,'{}','2026-11-25 20:28:52','2026-11-25 20:28:52'),(2,3,1,'sealed_letter',1,'{}','2026-11-27 00:02:01','2026-11-27 00:02:01'),(3,5,1,'sealed_letter',1,'{}','2026-11-27 00:34:48','2026-11-27 00:34:48'),(4,9,1,'sealed_letter',1,'{}','2026-11-27 01:36:04','2026-11-27 01:36:04'),(5,12,1,'sealed_letter',1,'{}','2026-11-27 19:13:48','2026-11-27 19:13:48'),(6,22,1,'sealed_letter',1,'{}','2026-11-27 19:52:20','2026-11-27 19:52:20'),(7,42,1,'sealed_letter',1,'{}','2026-11-28 11:30:44','2026-11-28 11:30:44'),(8,49,1,'sealed_letter',1,'{}','2026-11-28 12:43:43','2026-11-28 12:43:43');
/*!40000 ALTER TABLE `hmp_inventory_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_inventory_native`
--

DROP TABLE IF EXISTS `hmp_inventory_native`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_inventory_native` (
  `character_id` bigint(20) unsigned NOT NULL,
  `items_json` longtext NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`),
  CONSTRAINT `fk_hmp_inventory_native_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_inventory_native`
--

LOCK TABLES `hmp_inventory_native` WRITE;
/*!40000 ALTER TABLE `hmp_inventory_native` DISABLE KEYS */;
INSERT INTO `hmp_inventory_native` VALUES (1,'[{\"itemId\":\"AshwinderEggs\",\"holder\":\"ResourceInventory\",\"count\":3,\"kind\":\"item\"},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"8f2d70cbced7424b8a1faf0106b6bccb\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"7364cbd5a5054081976d58dbdc96b060\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"862f4cb47503407e90f3cdfa7d63a28f\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Moonstone\",\"holder\":\"ResourceInventory\",\"count\":5,\"kind\":\"item\"},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"c6fb03772c99425a9b5dc28521edf9ca\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-25 20:33:45'),(2,'[{\"itemId\":\"AshwinderEggs\",\"holder\":\"ResourceInventory\",\"count\":3,\"kind\":\"item\"},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"dbbde5fbae37411bb0fc8993fbba4dff\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"b5f42e68c8284e01ad99578dc317a4b9\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"918a41e8b98b4383885509ddf790f46a\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Moonstone\",\"holder\":\"ResourceInventory\",\"count\":5,\"kind\":\"item\"},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"ace4ef7e53cc436f894ade7a1f5eef76\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-27 00:07:53'),(3,'[{\"itemId\":\"AshwinderEggs\",\"holder\":\"ResourceInventory\",\"count\":3,\"kind\":\"item\"},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"ef714d33afa44f96ab088ad05bca90a7\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"712aaa6917ca4fd0a280f7352cb58e2f\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"252e9f714f4443859afcbb2e9401626c\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"590542019a6240d7961185aff664ddc3\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-27 00:35:05'),(4,'[{\"itemId\":\"AshwinderEggs\",\"holder\":\"ResourceInventory\",\"count\":3,\"kind\":\"item\"},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"6e1bad7b32fa4a08b69e0cf4864794e3\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"622bcfe520994aa4ae5b6c5c7a7fc231\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"5db88709bc6042fb80c445875061dfdd\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Moonstone\",\"holder\":\"ResourceInventory\",\"count\":5,\"kind\":\"item\"},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"e59ad738a23a4648b2f77801e269b752\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-27 01:36:33'),(5,'[{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"858044c44cf240969fb02dda63cc0c80\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"956e430bf5f043e69021223df53a84f7\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"d4d4d60ce0cb42a99b76efe6939a96bb\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"52c67b25818c434882df7b2724289479\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-27 19:13:48'),(6,'[{\"itemId\":\"Back_001_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"059b7d186e5d4ddcb65e7e770412c7e6\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"9cc1c2dd196641d4ab51e948aee9a4c5\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"cdd80ab7eca14be8b888395ca712831a\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"3cc384d3e13a4afeba3e69604dc31966\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"e562cfd9b68d4987ad4e8c968f025219\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Outfit_001_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"817259c09cfe4bb0a601bbd1ddf2c5fb\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-27 19:52:30'),(7,'[{\"itemId\":\"Back_001_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"370e90116c854245bc2907f3cee15ab0\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"1ca9688f01824fccadd3be3d5ba9034a\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"add0809feae648fea7fa132aa9b52aaf\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"6547e50cdf6247fc975e8ec07fa02a89\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"3894cbcdcf284b0bbce7739d8fe8169a\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Outfit_001_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"4b53243feace45c987b71055f713d109\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-28 11:30:55'),(8,'[{\"itemId\":\"Back_001_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"798857a7b1ca48649664b566db0cc9c3\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Face_005_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"dafb592c071a4795a7954274d811dbd6\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Hand_007_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"caa2e6fa981e4ad198dfac7ae5ea8aad\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Head_034_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"ec6a8b3c3f94444aa1219a99c28729ec\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Neck_043_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"ba7c35c0e7a34135b581a706b4957df8\",\"identified\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}},{\"itemId\":\"Outfit_001_Basic\",\"holder\":\"ActorBackpack\",\"count\":1,\"variation\":\"cd027737522a424783cffe9b70d13854\",\"identified\":true,\"equipped\":true,\"kind\":\"gear\",\"unique\":true,\"stats\":{\"level\":1,\"offense\":0,\"defense\":0,\"cooldown\":0,\"upgrades\":0,\"traits\":[]}}]','2026-11-28 12:43:50');
/*!40000 ALTER TABLE `hmp_inventory_native` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_job_audit`
--

DROP TABLE IF EXISTS `hmp_job_audit`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_job_audit` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `character_id` bigint(20) unsigned NOT NULL,
  `job_id` varchar(64) NOT NULL,
  `action` varchar(32) NOT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `from_grade` int(10) unsigned DEFAULT NULL,
  `to_grade` int(10) unsigned DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `reason_text` varchar(191) NOT NULL DEFAULT '',
  `metadata_json` longtext DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_hmp_job_audit_character` (`character_id`,`created_at`),
  KEY `idx_hmp_job_audit_job` (`job_id`,`created_at`),
  KEY `fk_hmp_job_audit_actor` (`actor_character_id`),
  CONSTRAINT `fk_hmp_job_audit_actor` FOREIGN KEY (`actor_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_job_audit_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_job_audit`
--

LOCK TABLES `hmp_job_audit` WRITE;
/*!40000 ALTER TABLE `hmp_job_audit` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_job_audit` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_job_employments`
--

DROP TABLE IF EXISTS `hmp_job_employments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_job_employments` (
  `character_id` bigint(20) unsigned NOT NULL,
  `job_id` varchar(64) NOT NULL,
  `grade` int(10) unsigned NOT NULL DEFAULT 0,
  `status` varchar(16) NOT NULL DEFAULT 'employed',
  `is_active` tinyint(1) NOT NULL DEFAULT 0,
  `active_character_id` bigint(20) unsigned GENERATED ALWAYS AS (case when `status` = 'employed' and `is_active` = 1 then `character_id` else NULL end) STORED,
  `hired_by` bigint(20) unsigned DEFAULT NULL,
  `hired_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `terminated_at` timestamp NULL DEFAULT NULL,
  `last_paid_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`character_id`,`job_id`),
  UNIQUE KEY `uq_hmp_job_active_character` (`active_character_id`),
  KEY `idx_hmp_job_employees` (`job_id`,`status`,`grade`),
  KEY `fk_hmp_job_employment_hirer` (`hired_by`),
  CONSTRAINT `fk_hmp_job_employment_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`),
  CONSTRAINT `fk_hmp_job_employment_hirer` FOREIGN KEY (`hired_by`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_job_employments`
--

LOCK TABLES `hmp_job_employments` WRITE;
/*!40000 ALTER TABLE `hmp_job_employments` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_job_employments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_loot_takes`
--

DROP TABLE IF EXISTS `hmp_loot_takes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_loot_takes` (
  `lootable_key` varchar(64) NOT NULL,
  `character_id` bigint(20) unsigned NOT NULL,
  `account_id` bigint(20) unsigned DEFAULT NULL,
  `taken_at` bigint(20) unsigned NOT NULL,
  `respawn_at` bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY (`lootable_key`,`character_id`),
  KEY `idx_hmp_loot_takes_respawn` (`respawn_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_loot_takes`
--

LOCK TABLES `hmp_loot_takes` WRITE;
/*!40000 ALTER TABLE `hmp_loot_takes` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_loot_takes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_progression_field_guides`
--

DROP TABLE IF EXISTS `hmp_progression_field_guides`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_progression_field_guides` (
  `character_id` bigint(20) unsigned NOT NULL,
  `snapshot_json` mediumtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`),
  CONSTRAINT `fk_hmp_progression_field_guide_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_progression_field_guides`
--

LOCK TABLES `hmp_progression_field_guides` WRITE;
/*!40000 ALTER TABLE `hmp_progression_field_guides` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_progression_field_guides` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_progression_floo_flames`
--

DROP TABLE IF EXISTS `hmp_progression_floo_flames`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_progression_floo_flames` (
  `character_id` bigint(20) unsigned NOT NULL,
  `destination_id` varchar(64) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`character_id`,`destination_id`),
  CONSTRAINT `fk_hmp_progression_floo_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_progression_floo_flames`
--

LOCK TABLES `hmp_progression_floo_flames` WRITE;
/*!40000 ALTER TABLE `hmp_progression_floo_flames` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_progression_floo_flames` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_progression_profiles`
--

DROP TABLE IF EXISTS `hmp_progression_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_progression_profiles` (
  `character_id` bigint(20) unsigned NOT NULL,
  `experience_points` bigint(20) unsigned NOT NULL DEFAULT 0,
  `native_level` smallint(5) unsigned NOT NULL DEFAULT 1,
  `talent_points` int(10) unsigned NOT NULL DEFAULT 0,
  `revision` bigint(20) unsigned NOT NULL DEFAULT 0,
  `applied_revision` bigint(20) unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`),
  CONSTRAINT `fk_hmp_progression_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_progression_profiles`
--

LOCK TABLES `hmp_progression_profiles` WRITE;
/*!40000 ALTER TABLE `hmp_progression_profiles` DISABLE KEYS */;
INSERT INTO `hmp_progression_profiles` VALUES (1,0,1,0,0,0,'2026-11-25 20:28:52','2026-11-25 20:28:52'),(2,0,1,0,0,0,'2026-11-27 00:02:01','2026-11-27 00:02:01'),(3,0,1,0,0,0,'2026-11-27 00:34:48','2026-11-27 00:34:48'),(4,0,1,0,0,0,'2026-11-27 01:36:04','2026-11-27 01:36:04'),(5,0,1,0,0,0,'2026-11-27 19:13:48','2026-11-27 19:13:48'),(6,0,1,0,0,0,'2026-11-27 19:52:19','2026-11-27 19:52:19'),(7,0,1,0,0,0,'2026-11-28 11:30:44','2026-11-28 11:30:44'),(8,0,1,0,0,0,'2026-11-28 12:43:43','2026-11-28 12:43:43');
/*!40000 ALTER TABLE `hmp_progression_profiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_progression_rewards`
--

DROP TABLE IF EXISTS `hmp_progression_rewards`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_progression_rewards` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reference_id` varchar(96) NOT NULL,
  `character_id` bigint(20) unsigned NOT NULL,
  `operation` varchar(8) NOT NULL,
  `amount` bigint(20) NOT NULL,
  `balance_before` bigint(20) unsigned DEFAULT NULL,
  `balance_after` bigint(20) unsigned DEFAULT NULL,
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `reason_text` varchar(191) NOT NULL DEFAULT '',
  `metadata_json` longtext DEFAULT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `error_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `completed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_progression_reward_reference` (`reference_id`),
  KEY `idx_hmp_progression_reward_character` (`character_id`,`id`),
  KEY `idx_hmp_progression_reward_status` (`status`,`id`),
  KEY `fk_hmp_progression_reward_actor` (`actor_character_id`),
  CONSTRAINT `fk_hmp_progression_reward_actor` FOREIGN KEY (`actor_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_progression_reward_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_progression_rewards`
--

LOCK TABLES `hmp_progression_rewards` WRITE;
/*!40000 ALTER TABLE `hmp_progression_rewards` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_progression_rewards` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_progression_talents`
--

DROP TABLE IF EXISTS `hmp_progression_talents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_progression_talents` (
  `character_id` bigint(20) unsigned NOT NULL,
  `talent_id` varchar(128) NOT NULL,
  `talent_level` smallint(5) unsigned NOT NULL DEFAULT 1,
  `status` varchar(16) NOT NULL DEFAULT 'owned',
  `acquisition` varchar(16) NOT NULL DEFAULT 'grant',
  `actor_character_id` bigint(20) unsigned DEFAULT NULL,
  `source_resource` varchar(64) NOT NULL,
  `reason_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`,`talent_id`),
  KEY `idx_hmp_progression_talents_status` (`character_id`,`status`),
  KEY `fk_hmp_progression_talent_actor` (`actor_character_id`),
  CONSTRAINT `fk_hmp_progression_talent_actor` FOREIGN KEY (`actor_character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_hmp_progression_talent_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_progression_talents`
--

LOCK TABLES `hmp_progression_talents` WRITE;
/*!40000 ALTER TABLE `hmp_progression_talents` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_progression_talents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_schema_migrations`
--

DROP TABLE IF EXISTS `hmp_schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_schema_migrations` (
  `resource` varchar(64) NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `name` varchar(128) NOT NULL,
  `checksum` char(64) NOT NULL,
  `applied_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`resource`,`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_schema_migrations`
--

LOCK TABLES `hmp_schema_migrations` WRITE;
/*!40000 ALTER TABLE `hmp_schema_migrations` DISABLE KEYS */;
INSERT INTO `hmp_schema_migrations` VALUES ('hmp-admin',1,'create admin audit warnings and bans','18001d08ab915e121e136920bea6dca6ed6491bedd0e8e31215731676f6ab0f8','2026-11-25 19:51:45'),('hmp-banking',1,'create bank accounts and auditable ledger','2b20b2d2d5fac66a1a0ca4ff2dba40363d96db06dd557f4f861d137df5ffbdaf','2026-11-25 19:51:42'),('hmp-banking',2,'rename knuts accounts and ledger rows to galleons','3b34cfe126da3513fb96ccaa669c37393690ffe037514ae3d64e1bb7305a2d88','2026-11-25 19:51:42'),('hmp-beasts',1,'create beast bags','735e474bf4dcdc68b9c11f03a56154c66f854c94cd8becdc1a2ba7aacdc11878','2026-11-25 19:51:43'),('hmp-business',1,'create businesses, counters, offers and the management ledger','c49c2e35fc5bf57ded8542bf17bc00c3f4d959754414af5867bd3f49e111b514','2026-11-25 19:51:44'),('hmp-core',1,'create core accounts, identities, characters, groups and metadata','22015453ea6aa93e4f633017e82c85c5465fc544779f6e0ff9a8bce6215820b2','2026-11-25 19:51:41'),('hmp-emotes',1,'create persistent emote alias overrides','e3e68286dc134edc7592027b23a705a37e40e99a57744990c4b5366bdf0ee7ea','2026-11-25 19:51:43'),('hmp-houses',1,'create house membership and house cup ledgers','49849a14a184fbc14edf172c6eaf373b44e6b5e3c9061dbb389660f43bf8ad68','2026-11-25 19:51:41'),('hmp-inventory',1,'create character inventories and native snapshots','a915ee1da620fd91eab60d7c19691eee90ee869ded78e4cb0ff4ccd782ba1709','2026-11-25 19:51:42'),('hmp-jobs',1,'create persistent employment and job audit ledger','d459d75144a23608f2a09e660fe1cd8a89efdd60c57bfbe54822808d6615f4fb','2026-11-25 19:51:44'),('hmp-loot',1,'create loot takes','ec0810f59b46e517e821fd527f1072624d6c028340582939ca1e8ce460d65f20','2026-11-25 19:51:43'),('hmp-progression',1,'create character progression, reward, and managed talent ledgers','889265065e4c67775e30d1c6be6f9e87abd9244eca0dddd2d60b179342caf9a4','2026-11-25 19:51:44'),('hmp-progression',2,'create the per-character Floo flame ledger','ffbf349c08732cbf67f2f2bd4d1769db099d07f88b3b1a407b3cdeeab80d4a6a','2026-11-25 19:51:44'),('hmp-progression',3,'create the per-character Field Guide snapshot','eaf59e00a15c0dbb8013b12764ea063a050111eb6adbde25783447d05e142840','2026-11-25 19:51:44'),('hmp-shops',1,'create shop stock and transaction ledger','f5e14dd8caea99993a0033a83b8c898a4ffc61e831a3e9980320c0939c9a5218','2026-11-25 19:51:43'),('hmp-shops',2,'rename the player-facing currency to galleons','322abc48b6b9226c17512ca397fe8efd6da232a75d36cd4b1eaefc2a41eee610','2026-11-25 19:51:43'),('hmp-worldstate',1,'create keyed world state','8710ebc8db5cd3c9d908b77555eabb023b646ba57b7ce0dc41641d7dcb64b625','2026-11-25 19:51:43'),('viccs-characters',1,'create viccs_character_profiles and viccs_character_wands','3e65099c5a92d33ec2402ff3d5f0b0988aba7dc8c838962654ea053974d97ca1','2026-11-26 23:55:37'),('viccs-characters',2,'add full_name, backstory, intro_completed and unique application ownership','ab4ce95aa9dde7f2c747214819b4288d99bc7e3a70b3be7eb41fd6374111fb57','2026-11-27 00:28:02'),('viccs-characters',3,'add robes_house and robes_applied persistence for house uniform sync','5dfee61a8df27eb6bef8c61046994ec2163b990ade929cf30093c3041346c0c1','2026-11-27 19:05:53'),('viccs-characters',4,'add dormitory, preferred_house, and word_count for complete portal sync','e5a1de72a7b9fcfb34f424fbd30a2fe48111547f2916108c8696ea048bf90ca4','2026-11-28 03:03:05'),('viccs-characters',5,'add application status, reviewer metadata and timestamp for Supabase sync','200ac2ca25cbaa92cee46d9f864c90a237dd68070d0d3e24db33d278061230f2','2026-11-28 12:38:58'),('viccs-core',1,'create viccs_audit and viccs_era_state','7ae65d489e18c32889cdde38fb826b488773f9be106477ebb26f8d8f19ce3d8e','2026-11-26 23:55:37'),('viccs-sorting',1,'create viccs_sorting_sessions','2e1a59743e2330d7613fad38af0a947534225d4fe3288d23feb8b612a62d3378','2026-11-26 23:55:37'),('viccs-sorting',2,'add preferred_house, suggested_house and player_choice columns','184840b1a8b3de79021f702be7435906193e4c4c513078fb32139e83c5021560','2026-11-28 12:41:42');
/*!40000 ALTER TABLE `hmp_schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_shop_stock`
--

DROP TABLE IF EXISTS `hmp_shop_stock`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_shop_stock` (
  `shop_id` varchar(64) NOT NULL,
  `offer_id` varchar(64) NOT NULL,
  `quantity` bigint(20) unsigned NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`shop_id`,`offer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_shop_stock`
--

LOCK TABLES `hmp_shop_stock` WRITE;
/*!40000 ALTER TABLE `hmp_shop_stock` DISABLE KEYS */;
INSERT INTO `hmp_shop_stock` VALUES ('business:pippins:hogsmeade','horklump',30,'2026-11-25 19:51:45'),('business:pippins:hogsmeade','wiggenweld',12,'2026-11-25 19:51:45'),('pippins','horklump',30,'2026-11-25 19:51:44'),('pippins','wiggenweld',12,'2026-11-25 19:51:43'),('spintwitches','bright-spark',5,'2026-11-25 19:51:43'),('spintwitches','night-dancer',5,'2026-11-25 19:51:44'),('spintwitches','silver-arrow',1,'2026-11-25 19:51:44'),('spintwitches','wildfire',5,'2026-11-25 19:51:44');
/*!40000 ALTER TABLE `hmp_shop_stock` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_shop_transactions`
--

DROP TABLE IF EXISTS `hmp_shop_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_shop_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reference_id` varchar(96) NOT NULL,
  `character_id` bigint(20) unsigned NOT NULL,
  `shop_id` varchar(64) NOT NULL,
  `offer_id` varchar(64) NOT NULL,
  `item_name` varchar(64) NOT NULL,
  `direction` varchar(8) NOT NULL,
  `quantity` int(10) unsigned NOT NULL,
  `unit_price` int(10) unsigned NOT NULL,
  `total_price` bigint(20) unsigned NOT NULL,
  `currency_id` varchar(64) NOT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `error_text` varchar(191) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `completed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hmp_shop_transaction_reference` (`reference_id`),
  KEY `idx_hmp_shop_transactions_character` (`character_id`,`created_at`),
  KEY `idx_hmp_shop_transactions_shop` (`shop_id`,`created_at`),
  CONSTRAINT `fk_hmp_shop_transactions_character` FOREIGN KEY (`character_id`) REFERENCES `hmp_characters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_shop_transactions`
--

LOCK TABLES `hmp_shop_transactions` WRITE;
/*!40000 ALTER TABLE `hmp_shop_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_shop_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hmp_world_state`
--

DROP TABLE IF EXISTS `hmp_world_state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `hmp_world_state` (
  `system_name` varchar(32) NOT NULL,
  `state_key` varchar(64) NOT NULL,
  `state_value` varchar(256) NOT NULL,
  `updated_by_account_id` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`system_name`,`state_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hmp_world_state`
--

LOCK TABLES `hmp_world_state` WRITE;
/*!40000 ALTER TABLE `hmp_world_state` DISABLE KEYS */;
/*!40000 ALTER TABLE `hmp_world_state` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `viccs_audit`
--

DROP TABLE IF EXISTS `viccs_audit`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `viccs_audit` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `resource` varchar(64) NOT NULL,
  `action` varchar(80) NOT NULL,
  `actor_character_id` int(11) DEFAULT NULL,
  `actor_name` varchar(80) NOT NULL DEFAULT 'Sistema',
  `target_character_id` int(11) DEFAULT NULL,
  `reason` varchar(240) NOT NULL DEFAULT '',
  `before_json` longtext DEFAULT NULL,
  `after_json` longtext DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_viccs_audit_resource` (`resource`),
  KEY `idx_viccs_audit_target` (`target_character_id`),
  KEY `idx_viccs_audit_created` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `viccs_audit`
--

LOCK TABLES `viccs_audit` WRITE;
/*!40000 ALTER TABLE `viccs_audit` DISABLE KEYS */;
INSERT INTO `viccs_audit` VALUES (1,'viccs-characters','robes.applied',6,'ADM ADM',6,'Uniforme inicial de ingressante em Hogwarts',NULL,'{\"house\":\"unaffiliated\",\"operations\":2,\"preservedCustomGear\":false}','2026-11-27 19:52:30'),(2,'viccs-characters','robes.applied',6,'ADM ADM',6,'Reaplicação manual via Livro do Jogador',NULL,'{\"house\":\"ravenclaw\",\"operations\":0,\"preservedCustomGear\":false}','2026-11-27 19:54:02'),(3,'viccs-characters','character.synced_on_create',7,'Yester Alastair',7,'Ficha 75448044-5ad3-4f9d-b404-ec59b0733db1 sincronizada no criador',NULL,'{\"applicationId\":\"75448044-5ad3-4f9d-b404-ec59b0733db1\",\"dormitory\":\"wizard\",\"wandHandle\":\"arrow-black\",\"wordCount\":3600}','2026-11-28 11:30:44'),(4,'viccs-characters','robes.applied',7,'Yester Alastair',7,'Uniforme inicial de ingressante em Hogwarts',NULL,'{\"house\":\"unaffiliated\",\"operations\":2,\"preservedCustomGear\":false}','2026-11-28 11:30:55'),(5,'viccs-characters','character.synced_on_create',8,'Pioneiro Da Pionaria',8,'Ficha 9b2d57bf-a513-496f-bc85-53a2aaa9a5d9 sincronizada no criador',NULL,'{\"applicationId\":\"9b2d57bf-a513-496f-bc85-53a2aaa9a5d9\",\"dormitory\":\"wizard\",\"wandHandle\":\"arrow-black\",\"wordCount\":3600}','2026-11-28 12:43:42'),(6,'viccs-characters','robes.applied',8,'Pioneiro Da Pionaria',8,'Uniforme inicial de ingressante em Hogwarts',NULL,'{\"house\":\"unaffiliated\",\"operations\":2,\"preservedCustomGear\":false}','2026-11-28 12:43:50'),(7,'viccs-characters','sorting.webhook.completed',8,'Pioneiro Da Pionaria',8,'Veredito final do Chapéu Seletor (\'hufflepuff\') enviado via hmp-webhooks',NULL,'{\"house\":\"hufflepuff\",\"secondaryHouse\":\"gryffindor\",\"hatstall\":false,\"playerChoice\":\"WEBSITE\",\"destination\":\"sorting_hat\"}','2026-11-28 12:44:23');
/*!40000 ALTER TABLE `viccs_audit` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `viccs_character_profiles`
--

DROP TABLE IF EXISTS `viccs_character_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `viccs_character_profiles` (
  `character_id` int(11) NOT NULL,
  `supabase_application_id` varchar(64) DEFAULT NULL,
  `discord_id` varchar(64) DEFAULT NULL,
  `full_name` varchar(120) DEFAULT NULL,
  `birth_date` varchar(32) NOT NULL DEFAULT '',
  `birth_place` varchar(80) NOT NULL DEFAULT 'Grã-Bretanha',
  `blood_status` varchar(24) NOT NULL DEFAULT 'half-blood',
  `dormitory` varchar(16) NOT NULL DEFAULT 'wizard',
  `academic_year` tinyint(3) unsigned NOT NULL DEFAULT 1,
  `patronus` varchar(80) NOT NULL DEFAULT '',
  `preferred_house` varchar(24) DEFAULT NULL,
  `character_backstory` longtext DEFAULT NULL,
  `word_count` int(10) unsigned NOT NULL DEFAULT 0,
  `house` varchar(24) DEFAULT NULL,
  `secondary_house` varchar(24) DEFAULT NULL,
  `hatstall` tinyint(1) NOT NULL DEFAULT 0,
  `sorted_at` timestamp NULL DEFAULT NULL,
  `application_status` varchar(24) NOT NULL DEFAULT 'approved',
  `application_reviewed_by` varchar(120) DEFAULT NULL,
  `application_reviewer_notes` text DEFAULT NULL,
  `application_status_updated_at` timestamp NULL DEFAULT NULL,
  `intro_completed` tinyint(1) NOT NULL DEFAULT 0,
  `robes_house` varchar(24) DEFAULT NULL,
  `robes_applied` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`),
  UNIQUE KEY `idx_viccs_profiles_app_unique` (`supabase_application_id`),
  KEY `idx_viccs_profiles_discord` (`discord_id`),
  KEY `idx_viccs_profiles_house` (`house`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `viccs_character_profiles`
--

LOCK TABLES `viccs_character_profiles` WRITE;
/*!40000 ALTER TABLE `viccs_character_profiles` DISABLE KEYS */;
INSERT INTO `viccs_character_profiles` VALUES (2,NULL,'181406123390271488',NULL,'','Grã-Bretanha','half-blood','wizard',1,'',NULL,NULL,0,'gryffindor','ravenclaw',0,'2026-11-27 00:05:43','approved',NULL,NULL,NULL,0,NULL,0,'2026-11-27 00:02:01','2026-11-27 00:05:43'),(3,NULL,'181406123390271488','DEV Dev','','Grã-Bretanha','half-blood','wizard',1,'',NULL,NULL,0,'gryffindor','hufflepuff',1,'2026-11-27 00:36:37','approved',NULL,NULL,NULL,0,NULL,0,'2026-11-27 00:34:48','2026-11-27 00:36:37'),(4,NULL,'181406123390271488','DEV DEV','','Grã-Bretanha','half-blood','wizard',1,'',NULL,NULL,0,'gryffindor','hufflepuff',0,'2026-11-27 01:37:25','approved',NULL,NULL,NULL,0,NULL,0,'2026-11-27 01:36:04','2026-11-27 01:37:25'),(5,NULL,'181406123390271488','ONE TWO','','Grã-Bretanha','half-blood','wizard',1,'',NULL,NULL,0,NULL,NULL,0,NULL,'approved',NULL,NULL,NULL,0,NULL,0,'2026-11-27 19:13:48','2026-11-27 19:13:48'),(6,NULL,'181406123390271488','ADM ADM','','Grã-Bretanha','half-blood','wizard',1,'',NULL,NULL,0,'ravenclaw','slytherin',0,'2026-11-27 19:53:03','approved',NULL,NULL,NULL,1,'ravenclaw',1,'2026-11-27 19:52:20','2026-11-27 19:53:21'),(7,'75448044-5ad3-4f9d-b404-ec59b0733db1','181406123390271488','Yester Alastair','1989-09-01','Brasil','half-blood','wizard',1,'','gryffindor','Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado?',3600,'slytherin','ravenclaw',0,'2026-11-28 11:31:26','approved',NULL,NULL,NULL,1,'slytherin',1,'2026-11-28 11:30:44','2026-11-28 11:31:48'),(8,'9b2d57bf-a513-496f-bc85-53a2aaa9a5d9','181406123390271488','Pioneiro Da Pionaria','1875-09-19','Xique-Xique','pure-blood','wizard',1,'','hufflepuff','Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado? Lula cadê meu namorado?',3600,'hufflepuff','gryffindor',0,'2026-11-28 15:44:23','approved','Gabinete Ministerial',NULL,'2026-11-28 15:43:43',1,'hufflepuff',1,'2026-11-28 12:43:42','2026-11-28 12:45:16');
/*!40000 ALTER TABLE `viccs_character_profiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `viccs_character_wands`
--

DROP TABLE IF EXISTS `viccs_character_wands`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `viccs_character_wands` (
  `character_id` int(11) NOT NULL,
  `wood` varchar(64) NOT NULL,
  `core` varchar(80) NOT NULL,
  `length` varchar(32) NOT NULL,
  `flexibility` varchar(48) NOT NULL,
  `handle_id` varchar(64) NOT NULL,
  `chosen_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `viccs_character_wands`
--

LOCK TABLES `viccs_character_wands` WRITE;
/*!40000 ALTER TABLE `viccs_character_wands` DISABLE KEYS */;
INSERT INTO `viccs_character_wands` VALUES (2,'Carvalho Inglês','Pena de Fênix','11 polegadas','Firme','imperial-brown-gold','2026-11-27 00:02:01','2026-11-27 00:02:01'),(3,'Carvalho Inglês','Pena de Fênix','11 polegadas','Firme','imperial-brown-gold','2026-11-27 00:34:48','2026-11-27 00:34:48'),(4,'Carvalho Inglês','Pena de Fênix','11 polegadas','Firme','imperial-brown-gold','2026-11-27 01:36:04','2026-11-27 01:36:04'),(5,'Carvalho Inglês','Pena de Fênix','11 polegadas','Firme','imperial-brown-gold','2026-11-27 19:13:48','2026-11-27 19:13:48'),(6,'Carvalho Inglês','Pena de Fênix','11 polegadas','Firme','imperial-brown-gold','2026-11-27 19:52:20','2026-11-27 19:52:20'),(7,'Videira','Pena de Fênix','13½ polegadas','Firme','arrow-black','2026-11-28 11:30:44','2026-11-28 11:30:44'),(8,'Nogueira Negra','Pelo de Unicórnio','14 polegadas','Dócil','arrow-black','2026-11-28 12:43:42','2026-11-28 12:43:42');
/*!40000 ALTER TABLE `viccs_character_wands` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `viccs_era_state`
--

DROP TABLE IF EXISTS `viccs_era_state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `viccs_era_state` (
  `id` tinyint(3) unsigned NOT NULL,
  `era_id` varchar(64) NOT NULL,
  `academic_year` smallint(5) unsigned NOT NULL,
  `headmaster` varchar(120) NOT NULL,
  `term` varchar(32) NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `viccs_era_state`
--

LOCK TABLES `viccs_era_state` WRITE;
/*!40000 ALTER TABLE `viccs_era_state` DISABLE KEYS */;
INSERT INTO `viccs_era_state` VALUES (1,'post-war-2000s',2000,'Aurelian Vale Diggory','autumn','2026-11-26 23:55:37');
/*!40000 ALTER TABLE `viccs_era_state` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `viccs_sorting_sessions`
--

DROP TABLE IF EXISTS `viccs_sorting_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `viccs_sorting_sessions` (
  `character_id` int(11) NOT NULL,
  `status` varchar(24) NOT NULL,
  `question_ids_json` text NOT NULL,
  `option_tokens_json` text NOT NULL,
  `current_index` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `scores_json` text NOT NULL,
  `is_hatstall` tinyint(1) NOT NULL DEFAULT 0,
  `preferred_house` char(1) DEFAULT NULL,
  `suggested_house` char(1) DEFAULT NULL,
  `player_choice` varchar(24) DEFAULT NULL,
  `primary_house` char(1) DEFAULT NULL,
  `secondary_house` char(1) DEFAULT NULL,
  `score_diff` decimal(8,4) DEFAULT NULL,
  `started_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `completed_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`character_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `viccs_sorting_sessions`
--

LOCK TABLES `viccs_sorting_sessions` WRITE;
/*!40000 ALTER TABLE `viccs_sorting_sessions` DISABLE KEYS */;
INSERT INTO `viccs_sorting_sessions` VALUES (2,'COMPLETED','[\"q_injustice\",\"q_strategy\",\"q_artifacts\",\"q_instinct\",\"q_legacy\",\"q_potion\",\"q_nature\",\"q_truth\"]','[]',8,'{\"G\":11.7,\"R\":7.4,\"H\":4.5,\"S\":3.8}',0,NULL,NULL,NULL,'G','R',4.3000,'2026-11-27 00:04:18','2026-11-27 03:05:43','2026-11-27 00:05:43'),(3,'COMPLETED','[\"q_nature\",\"q_truth\",\"q_solitude\",\"q_box\",\"q_potion\",\"q_fork\",\"q_injustice\",\"q_strategy\",\"q_hatstall\"]','[]',9,'{\"G\":10.5,\"R\":6.8,\"H\":9.1,\"S\":4.8}',1,NULL,NULL,NULL,'G','H',1.4000,'2026-11-27 00:36:29','2026-11-27 03:36:37','2026-11-27 00:36:37'),(4,'COMPLETED','[\"q_artifacts\",\"q_fork\",\"q_legacy\",\"q_nature\",\"q_solitude\",\"q_box\",\"q_potion\",\"q_strategy\"]','[]',8,'{\"G\":13.6,\"R\":2.4,\"H\":6.4,\"S\":5.1}',0,NULL,NULL,NULL,'G','H',7.2000,'2026-11-27 01:37:12','2026-11-27 04:37:25','2026-11-27 01:37:25'),(6,'COMPLETED','[\"q_box\",\"q_instinct\",\"q_injustice\",\"q_strategy\",\"q_moral\",\"q_fork\",\"q_nature\",\"q_solitude\"]','[]',8,'{\"G\":5.3,\"R\":11.9,\"H\":2.7,\"S\":7.7}',0,NULL,NULL,NULL,'R','S',4.2000,'2026-11-27 19:52:31','2026-11-27 22:53:03','2026-11-27 19:53:03'),(7,'COMPLETED','[\"q_potion\",\"q_strategy\",\"q_truth\",\"q_legacy\",\"q_box\",\"q_artifacts\",\"q_solitude\",\"q_moral\"]','[]',8,'{\"G\":5.6,\"R\":6.6,\"H\":6.3,\"S\":9.2}',0,NULL,NULL,NULL,'S','R',2.6000,'2026-11-28 11:30:56','2026-11-28 14:31:26','2026-11-28 11:31:26'),(8,'COMPLETED','[\"q_box\",\"q_fork\",\"q_nature\",\"q_instinct\",\"q_solitude\",\"q_truth\",\"q_injustice\",\"q_moral\"]','[]',8,'{\"G\":9.5,\"R\":7.1,\"H\":4.5,\"S\":6.4}',0,'H','G','WEBSITE','H','G',2.4000,'2026-11-28 12:43:51','2026-11-28 15:44:23','2026-11-28 12:44:23');
/*!40000 ALTER TABLE `viccs_sorting_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping events for database 'hogwartsmp'
--

--
-- Dumping routines for database 'hogwartsmp'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-28 13:29:07
