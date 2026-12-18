export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "article_qa_assessments": {
                  Row: {
                    "article_id": string,"created_at": string,"id": string,"qa_notes": NonNullable<Json>,"qa_q1": string | null,"qa_q10": string | null,"qa_q2": string | null,"qa_q3": string | null,"qa_q4": string | null,"qa_q5": string | null,"qa_q6": string | null,"qa_q7": string | null,"qa_q8": string | null,"qa_q9": string | null,"qa_score": number | null,"review_id": string,"reviewer_id": string | null,"reviewer_slot": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "article_id": string,"created_at"?: string,"id"?: string,"qa_notes"?: NonNullable<Json>,"qa_q1"?: string | null,"qa_q10"?: string | null,"qa_q2"?: string | null,"qa_q3"?: string | null,"qa_q4"?: string | null,"qa_q5"?: string | null,"qa_q6"?: string | null,"qa_q7"?: string | null,"qa_q8"?: string | null,"qa_q9"?: string | null,"qa_score"?: number | null,"review_id": string,"reviewer_id"?: string | null,"reviewer_slot": number,"updated_at"?: string
                  }
                  Update: {
                    "article_id"?: string,"created_at"?: string,"id"?: string,"qa_notes"?: NonNullable<Json>,"qa_q1"?: string | null,"qa_q10"?: string | null,"qa_q2"?: string | null,"qa_q3"?: string | null,"qa_q4"?: string | null,"qa_q5"?: string | null,"qa_q6"?: string | null,"qa_q7"?: string | null,"qa_q8"?: string | null,"qa_q9"?: string | null,"qa_score"?: number | null,"review_id"?: string,"reviewer_id"?: string | null,"reviewer_slot"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "article_qa_assessments_article_id_fkey"
      columns: ["article_id"]
isOneToOne: false
      referencedRelation: "articles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "article_qa_assessments_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"articles": {
                  Row: {
                    "abstract": string | null,"adverse_events": string | null,"age_range": string | null,"amputation_cause": (string)[] | null,"amputation_level": (string)[] | null,"author": string | null,"charting_percent": number | null,"control_strategy": (string)[] | null,"country": string | null,"created_at": string,"dof": string | null,"doi": string | null,"evaluation_type": (string)[] | null,"feedback_modalities": (string)[] | null,"feedback_modalities_text": string | null,"first_author": string | null,"functional_tests": (string)[] | null,"gaps": string | null,"growth_accommodation": string | null,"has_pediatric_participants": string | null,"id": string,"included": boolean,"is_draft": boolean,"last_author": string | null,"linked_report_id": string | null,"manufacturing_method": string | null,"pdf_url": string | null,"pediatric_approach": string | null,"pediatric_level": string | null,"primary_research_question": string | null,"prosthesis_level": string | null,"prosthesis_name": string | null,"publication_place": string | null,"publication_type": string | null,"q1": string | null,"q2": string | null,"q3": string | null,"q4": string | null,"q5": string | null,"qa_consensus_status": string,"qa_notes": NonNullable<Json>,"qa_q1": string | null,"qa_q10": string | null,"qa_q2": string | null,"qa_q3": string | null,"qa_q4": string | null,"qa_q5": string | null,"qa_q6": string | null,"qa_q7": string | null,"qa_q8": string | null,"qa_q9": string | null,"qa_score": number | null,"quantitative_results": string | null,"research_questions": (string)[] | null,"review_id": string,"review_status": string,"sample_composition": string | null,"sample_size": number | null,"sensors": (string)[] | null,"sensors_used": string | null,"setting": (string)[] | null,"source_database": string | null,"statistical_tests_performed": string | null,"statistical_tests_specified": string | null,"study_design": string | null,"study_id": string | null,"technical_challenges": string | null,"technical_innovation": string | null,"title": string | null,"universities": string | null,"updated_at": string,"usage_outcomes": string | null,"user_id": string,"verify_peer1": boolean,"verify_peer1_at": string | null,"verify_peer1_by": string | null,"verify_peer2": boolean,"verify_peer2_at": string | null,"verify_peer2_by": string | null,"verify_qa3": boolean,"verify_qa3_at": string | null,"verify_qa3_by": string | null,"verify_qa4": boolean,"verify_qa4_at": string | null,"verify_qa4_by": string | null,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "abstract"?: string | null,"adverse_events"?: string | null,"age_range"?: string | null,"amputation_cause"?: (string)[] | null,"amputation_level"?: (string)[] | null,"author"?: string | null,"charting_percent"?: never,"control_strategy"?: (string)[] | null,"country"?: string | null,"created_at"?: string,"dof"?: string | null,"doi"?: string | null,"evaluation_type"?: (string)[] | null,"feedback_modalities"?: (string)[] | null,"feedback_modalities_text"?: string | null,"first_author"?: string | null,"functional_tests"?: (string)[] | null,"gaps"?: string | null,"growth_accommodation"?: string | null,"has_pediatric_participants"?: string | null,"id"?: string,"included"?: boolean,"is_draft"?: boolean,"last_author"?: string | null,"linked_report_id"?: string | null,"manufacturing_method"?: string | null,"pdf_url"?: string | null,"pediatric_approach"?: string | null,"pediatric_level"?: string | null,"primary_research_question"?: string | null,"prosthesis_level"?: string | null,"prosthesis_name"?: string | null,"publication_place"?: string | null,"publication_type"?: string | null,"q1"?: string | null,"q2"?: string | null,"q3"?: string | null,"q4"?: string | null,"q5"?: string | null,"qa_consensus_status"?: string,"qa_notes"?: NonNullable<Json>,"qa_q1"?: string | null,"qa_q10"?: string | null,"qa_q2"?: string | null,"qa_q3"?: string | null,"qa_q4"?: string | null,"qa_q5"?: string | null,"qa_q6"?: string | null,"qa_q7"?: string | null,"qa_q8"?: string | null,"qa_q9"?: string | null,"qa_score"?: number | null,"quantitative_results"?: string | null,"research_questions"?: (string)[] | null,"review_id": string,"review_status"?: string,"sample_composition"?: string | null,"sample_size"?: number | null,"sensors"?: (string)[] | null,"sensors_used"?: string | null,"setting"?: (string)[] | null,"source_database"?: string | null,"statistical_tests_performed"?: string | null,"statistical_tests_specified"?: string | null,"study_design"?: string | null,"study_id"?: string | null,"technical_challenges"?: string | null,"technical_innovation"?: string | null,"title"?: string | null,"universities"?: string | null,"updated_at"?: string,"usage_outcomes"?: string | null,"user_id": string,"verify_peer1"?: boolean,"verify_peer1_at"?: string | null,"verify_peer1_by"?: string | null,"verify_peer2"?: boolean,"verify_peer2_at"?: string | null,"verify_peer2_by"?: string | null,"verify_qa3"?: boolean,"verify_qa3_at"?: string | null,"verify_qa3_by"?: string | null,"verify_qa4"?: boolean,"verify_qa4_at"?: string | null,"verify_qa4_by"?: string | null,"year"?: number | null
                  }
                  Update: {
                    "abstract"?: string | null,"adverse_events"?: string | null,"age_range"?: string | null,"amputation_cause"?: (string)[] | null,"amputation_level"?: (string)[] | null,"author"?: string | null,"charting_percent"?: never,"control_strategy"?: (string)[] | null,"country"?: string | null,"created_at"?: string,"dof"?: string | null,"doi"?: string | null,"evaluation_type"?: (string)[] | null,"feedback_modalities"?: (string)[] | null,"feedback_modalities_text"?: string | null,"first_author"?: string | null,"functional_tests"?: (string)[] | null,"gaps"?: string | null,"growth_accommodation"?: string | null,"has_pediatric_participants"?: string | null,"id"?: string,"included"?: boolean,"is_draft"?: boolean,"last_author"?: string | null,"linked_report_id"?: string | null,"manufacturing_method"?: string | null,"pdf_url"?: string | null,"pediatric_approach"?: string | null,"pediatric_level"?: string | null,"primary_research_question"?: string | null,"prosthesis_level"?: string | null,"prosthesis_name"?: string | null,"publication_place"?: string | null,"publication_type"?: string | null,"q1"?: string | null,"q2"?: string | null,"q3"?: string | null,"q4"?: string | null,"q5"?: string | null,"qa_consensus_status"?: string,"qa_notes"?: NonNullable<Json>,"qa_q1"?: string | null,"qa_q10"?: string | null,"qa_q2"?: string | null,"qa_q3"?: string | null,"qa_q4"?: string | null,"qa_q5"?: string | null,"qa_q6"?: string | null,"qa_q7"?: string | null,"qa_q8"?: string | null,"qa_q9"?: string | null,"qa_score"?: number | null,"quantitative_results"?: string | null,"research_questions"?: (string)[] | null,"review_id"?: string,"review_status"?: string,"sample_composition"?: string | null,"sample_size"?: number | null,"sensors"?: (string)[] | null,"sensors_used"?: string | null,"setting"?: (string)[] | null,"source_database"?: string | null,"statistical_tests_performed"?: string | null,"statistical_tests_specified"?: string | null,"study_design"?: string | null,"study_id"?: string | null,"technical_challenges"?: string | null,"technical_innovation"?: string | null,"title"?: string | null,"universities"?: string | null,"updated_at"?: string,"usage_outcomes"?: string | null,"user_id"?: string,"verify_peer1"?: boolean,"verify_peer1_at"?: string | null,"verify_peer1_by"?: string | null,"verify_peer2"?: boolean,"verify_peer2_at"?: string | null,"verify_peer2_by"?: string | null,"verify_qa3"?: boolean,"verify_qa3_at"?: string | null,"verify_qa3_by"?: string | null,"verify_qa4"?: boolean,"verify_qa4_at"?: string | null,"verify_qa4_by"?: string | null,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "articles_linked_report_id_fkey"
      columns: ["linked_report_id"]
isOneToOne: false
      referencedRelation: "articles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "articles_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"calibration_consensus": {
                  Row: {
                    "criterion_code": string | null,"decision": string,"note": string | null,"record_id": string,"review_id": string,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "criterion_code"?: string | null,"decision": string,"note"?: string | null,"record_id": string,"review_id": string,"updated_at"?: string,"updated_by"?: string
                  }
                  Update: {
                    "criterion_code"?: string | null,"decision"?: string,"note"?: string | null,"record_id"?: string,"review_id"?: string,"updated_at"?: string,"updated_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calibration_consensus_record_id_fkey"
      columns: ["record_id"]
isOneToOne: true
      referencedRelation: "screening_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calibration_consensus_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"edge_rate_limits": {
                  Row: {
                    "endpoint": string,"ip_address": unknown,"request_count": number,"subject_key": string,"updated_at": string,"user_id": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "endpoint": string,"ip_address"?: unknown,"request_count"?: number,"subject_key": string,"updated_at"?: string,"user_id": string,"window_start": string
                  }
                  Update: {
                    "endpoint"?: string,"ip_address"?: unknown,"request_count"?: number,"subject_key"?: string,"updated_at"?: string,"user_id"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"protocol_criteria": {
                  Row: {
                    "code": string,"id": string,"kind": string,"position": number,"review_id": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"id"?: string,"kind": string,"position"?: number,"review_id": string,"text": string
                  }
                  Update: {
                    "code"?: string,"id"?: string,"kind"?: string,"position"?: number,"review_id"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocol_criteria_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"protocol_database_files": {
                  Row: {
                    "database_id": string,"file_name": string,"file_type": string,"id": string,"records_crossdb": number | null,"records_imported": number | null,"records_skipped": number | null,"records_total": number | null,"review_id": string,"storage_path": string,"uploaded_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "database_id": string,"file_name": string,"file_type": string,"id"?: string,"records_crossdb"?: number | null,"records_imported"?: number | null,"records_skipped"?: number | null,"records_total"?: number | null,"review_id": string,"storage_path": string,"uploaded_at"?: string,"user_id": string
                  }
                  Update: {
                    "database_id"?: string,"file_name"?: string,"file_type"?: string,"id"?: string,"records_crossdb"?: number | null,"records_imported"?: number | null,"records_skipped"?: number | null,"records_total"?: number | null,"review_id"?: string,"storage_path"?: string,"uploaded_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocol_database_files_database_id_fkey"
      columns: ["database_id"]
isOneToOne: false
      referencedRelation: "protocol_databases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "protocol_database_files_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"protocol_databases": {
                  Row: {
                    "created_at": string,"id": string,"language_filtered": boolean,"name": string,"results_count": number | null,"review_id": string,"search_field": string | null,"search_notes": string | null,"search_string": string | null,"searched_at": string | null,"updated_at": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"language_filtered"?: boolean,"name": string,"results_count"?: number | null,"review_id": string,"search_field"?: string | null,"search_notes"?: string | null,"search_string"?: string | null,"searched_at"?: string | null,"updated_at"?: string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"language_filtered"?: boolean,"name"?: string,"results_count"?: number | null,"review_id"?: string,"search_field"?: string | null,"search_notes"?: string | null,"search_string"?: string | null,"searched_at"?: string | null,"updated_at"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocol_databases_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"protocol_qa_items": {
                  Row: {
                    "description": string | null,"label": string,"review_id": string,"slot": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"label": string,"review_id": string,"slot": string
                  }
                  Update: {
                    "description"?: string | null,"label"?: string,"review_id"?: string,"slot"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocol_qa_items_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"protocol_questions": {
                  Row: {
                    "code": string,"id": string,"is_main": boolean,"label": string,"position": number,"review_id": string,"text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"id"?: string,"is_main"?: boolean,"label": string,"position"?: number,"review_id": string,"text"?: string | null
                  }
                  Update: {
                    "code"?: string,"id"?: string,"is_main"?: boolean,"label"?: string,"position"?: number,"review_id"?: string,"text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocol_questions_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"protocols": {
                  Row: {
                    "created_at": string,"extraction_notes": string | null,"id": string,"keywords": NonNullable<Json>,"languages": (string)[] | null,"objective": string | null,"period_from": number | null,"period_to": number | null,"picoc": NonNullable<Json>,"review_id": string,"review_type": string,"search_string": string | null,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"extraction_notes"?: string | null,"id"?: string,"keywords"?: NonNullable<Json>,"languages"?: (string)[] | null,"objective"?: string | null,"period_from"?: number | null,"period_to"?: number | null,"picoc"?: NonNullable<Json>,"review_id": string,"review_type"?: string,"search_string"?: string | null,"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"extraction_notes"?: string | null,"id"?: string,"keywords"?: NonNullable<Json>,"languages"?: (string)[] | null,"objective"?: string | null,"period_from"?: number | null,"period_to"?: number | null,"picoc"?: NonNullable<Json>,"review_id"?: string,"review_type"?: string,"search_string"?: string | null,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocols_review_id_fkey"
      columns: ["review_id"]
isOneToOne: true
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"review_members": {
                  Row: {
                    "created_at": string,"is_adjudicator": boolean,"review_id": string,"reviewer_slot": number | null,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"is_adjudicator"?: boolean,"review_id": string,"reviewer_slot"?: number | null,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"is_adjudicator"?: boolean,"review_id"?: string,"reviewer_slot"?: number | null,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_members_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"review_prompts": {
                  Row: {
                    "content": string,"created_at": string,"id": string,"name": string,"review_id": string,"stage": string,"updated_at": string,"version": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string,"id"?: string,"name": string,"review_id": string,"stage"?: string,"updated_at"?: string,"version"?: string | null
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"id"?: string,"name"?: string,"review_id"?: string,"stage"?: string,"updated_at"?: string,"version"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_prompts_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "created_at": string,"created_by": string,"dual_screening": boolean,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"dual_screening"?: boolean,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"dual_screening"?: boolean,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"screening_decision_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"id": number,"record_id": string,"review_id": string,"source": string,"stage": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"data": NonNullable<Json>,"id"?: never,"record_id": string,"review_id": string,"source": string,"stage": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"record_id"?: string,"review_id"?: string,"source"?: string,"stage"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "screening_decision_log_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"screening_decisions": {
                  Row: {
                    "created_at": string,"criterion_code": string | null,"decision": string,"id": string,"note": string | null,"pediatric_level": string | null,"record_id": string,"review_id": string,"reviewer_id": string,"reviewer_slot": number,"stage": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"criterion_code"?: string | null,"decision": string,"id"?: string,"note"?: string | null,"pediatric_level"?: string | null,"record_id": string,"review_id": string,"reviewer_id": string,"reviewer_slot": number,"stage": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"criterion_code"?: string | null,"decision"?: string,"id"?: string,"note"?: string | null,"pediatric_level"?: string | null,"record_id"?: string,"review_id"?: string,"reviewer_id"?: string,"reviewer_slot"?: number,"stage"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "screening_decisions_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "screening_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "screening_decisions_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"screening_records": {
                  Row: {
                    "abstract": string | null,"article_id": string | null,"authors": string | null,"calibration_batch": number | null,"citation_count": number | null,"citation_source": string | null,"citations_checked_at": string | null,"comments": string | null,"created_at": string,"criterion_code": string | null,"document_type": string | null,"doi": string | null,"ft_outcome": string | null,"id": string,"journal": string | null,"keywords": string | null,"pdf_path": string | null,"pediatric_level": string | null,"retrieval_note": string | null,"retrieval_status": string | null,"review_id": string,"screened_at": string | null,"screened_by": string | null,"source_database": string | null,"source_file_id": string | null,"status": string,"ta_outcome": string | null,"title": string | null,"updated_at": string,"url": string | null,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "abstract"?: string | null,"article_id"?: string | null,"authors"?: string | null,"calibration_batch"?: number | null,"citation_count"?: number | null,"citation_source"?: string | null,"citations_checked_at"?: string | null,"comments"?: string | null,"created_at"?: string,"criterion_code"?: string | null,"document_type"?: string | null,"doi"?: string | null,"ft_outcome"?: string | null,"id"?: string,"journal"?: string | null,"keywords"?: string | null,"pdf_path"?: string | null,"pediatric_level"?: string | null,"retrieval_note"?: string | null,"retrieval_status"?: string | null,"review_id": string,"screened_at"?: string | null,"screened_by"?: string | null,"source_database"?: string | null,"source_file_id"?: string | null,"status"?: string,"ta_outcome"?: string | null,"title"?: string | null,"updated_at"?: string,"url"?: string | null,"year"?: number | null
                  }
                  Update: {
                    "abstract"?: string | null,"article_id"?: string | null,"authors"?: string | null,"calibration_batch"?: number | null,"citation_count"?: number | null,"citation_source"?: string | null,"citations_checked_at"?: string | null,"comments"?: string | null,"created_at"?: string,"criterion_code"?: string | null,"document_type"?: string | null,"doi"?: string | null,"ft_outcome"?: string | null,"id"?: string,"journal"?: string | null,"keywords"?: string | null,"pdf_path"?: string | null,"pediatric_level"?: string | null,"retrieval_note"?: string | null,"retrieval_status"?: string | null,"review_id"?: string,"screened_at"?: string | null,"screened_by"?: string | null,"source_database"?: string | null,"source_file_id"?: string | null,"status"?: string,"ta_outcome"?: string | null,"title"?: string | null,"updated_at"?: string,"url"?: string | null,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "screening_records_article_id_fkey"
      columns: ["article_id"]
isOneToOne: false
      referencedRelation: "articles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "screening_records_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "screening_records_source_file_id_fkey"
      columns: ["source_file_id"]
isOneToOne: false
      referencedRelation: "protocol_database_files"
      referencedColumns: ["id"]
    }
                  ]
                },"screening_resolutions": {
                  Row: {
                    "created_at": string,"criterion_code": string | null,"decision": string,"id": string,"method": string,"note": string | null,"pediatric_level": string | null,"record_id": string,"resolved_by": string,"review_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"criterion_code"?: string | null,"decision": string,"id"?: string,"method": string,"note"?: string | null,"pediatric_level"?: string | null,"record_id": string,"resolved_by": string,"review_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"criterion_code"?: string | null,"decision"?: string,"id"?: string,"method"?: string,"note"?: string | null,"pediatric_level"?: string | null,"record_id"?: string,"resolved_by"?: string,"review_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "screening_resolutions_record_id_fkey"
      columns: ["record_id"]
isOneToOne: true
      referencedRelation: "screening_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "screening_resolutions_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_review_member":
{ Args: { "p_email": string,"p_review_id": string }; Returns: undefined
                           },
"apply_screening_outcome":
{ Args: { "p_record_id": string,"p_stage": string }; Returns: undefined
                           },
"can_view_qa_assessment":
{ Args: { "p_article_id": string,"p_review_id": string,"p_slot": number }; Returns: boolean
                           },
"check_exclusion_code":
{ Args: { "p_code": string,"p_review_id": string }; Returns: undefined
                           },
"consume_edge_rate_limit":
{ Args: { "p_endpoint": string,"p_ip": unknown,"p_limit": number,"p_subject_key": string,"p_user_id": string,"p_window_seconds": number }; Returns: boolean
                           },
"create_review":
{ Args: { "p_name": string }; Returns: string
                           },
"discard_calibration_samples":
{ Args: { "p_review_id": string }; Returns: undefined
                           },
"draw_calibration_sample":
{ Args: { "p_review_id": string,"p_size"?: number }; Returns: number
                           },
"find_article_for_record":
{ Args: { "p_doi": string,"p_review_id": string,"p_title": string }; Returns: string
                           },
"is_review_member":
{ Args: { "rid": string }; Returns: boolean
                           },
"is_review_owner":
{ Args: { "rid": string }; Returns: boolean
                           },
"list_review_members":
{ Args: { "p_review_id": string }; Returns: {
              "email": string,"full_name": string,"is_adjudicator": boolean,"reviewer_slot": number,"role": string,"user_id": string
            }[]
                           },
"match_key_doi":
{ Args: { "p_doi": string }; Returns: string
                           },
"match_key_title":
{ Args: { "p_title": string }; Returns: string
                           },
"my_reviewer_slot":
{ Args: { "rid": string }; Returns: number
                           },
"next_study_id":
{ Args: { "p_review_id": string,"p_source": string }; Returns: string
                           },
"qa_consensus_status_of":
{ Args: { "p_article_id": string,"p_final_answered": number }; Returns: string
                           },
"save_protocol_lists":
{ Args: { "p_criteria": Json,"p_qa": Json,"p_questions": Json,"p_review_id": string }; Returns: undefined
                           },
"screening_pair_complete":
{ Args: { "p_record_id": string,"p_stage": string }; Returns: boolean
                           },
"screening_started":
{ Args: { "p_review_id": string }; Returns: boolean
                           },
"set_adjudicator":
{ Args: { "p_is_adjudicator": boolean,"p_review_id": string,"p_user_id": string }; Returns: undefined
                           },
"set_reviewer_slot":
{ Args: { "p_review_id": string,"p_slot": number,"p_user_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
