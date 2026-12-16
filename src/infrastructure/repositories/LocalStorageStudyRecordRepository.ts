/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ComprehensiveStatistics, StudyRecord } from '../../domain/models/index.ts';
import { IStudyRecordRepository } from '../../domain/repositories/index.ts';
import { calculateComprehensiveStatistics } from '../../utils/statisticsCalculator.ts';

const STORAGE_KEY = 'tulips_study_records_v2';

export class LocalStorageStudyRecordRepository implements IStudyRecordRepository {
  private records: StudyRecord[] = [];

  constructor() {
    this.init();
  }

  private init() {
    // 過去の古いシードデータを削除
    localStorage.removeItem('tulips_study_records');

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.records = parsed;
          return;
        }
      } catch (e) {
        console.error('Failed to parse study records from localStorage', e);
      }
    }

    // 初回は全て空データで初期化
    this.records = [];
    this.save();
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch (e) {
      console.error('Failed to save study records to localStorage', e);
    }
  }

  async getRecordsByUser(userId: string): Promise<StudyRecord[]> {
    return this.records
      .filter((r) => r.userId === userId)
      .sort((a, b) => (a.date === b.date ? (a.createdAt > b.createdAt ? -1 : 1) : a.date > b.date ? -1 : 1));
  }

  async getRecordsByDateRange(userId: string, startDate: string, endDate: string): Promise<StudyRecord[]> {
    return this.records
      .filter((r) => r.userId === userId && r.date >= startDate && r.date <= endDate)
      .sort((a, b) => (a.date > b.date ? -1 : 1));
  }

  async getAllRecords(): Promise<StudyRecord[]> {
    return [...this.records];
  }

  async addRecord(record: Omit<StudyRecord, 'id' | 'createdAt'> & { id?: string; createdAt?: string }): Promise<StudyRecord> {
    const recordId = record.id || `record-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = record.createdAt || new Date().toISOString();
    
    // 既存の同一IDがあれば重複挿入を回避
    const existingIdx = this.records.findIndex((r) => r.id === recordId);
    if (existingIdx !== -1) {
      return this.records[existingIdx];
    }

    const newRecord: StudyRecord = {
      ...record,
      id: recordId,
      createdAt,
    };
    this.records.unshift(newRecord);
    this.save();
    return newRecord;
  }

  async deleteRecord(id: string): Promise<boolean> {
    const prevLength = this.records.length;
    this.records = this.records.filter((r) => r.id !== id);
    if (this.records.length !== prevLength) {
      this.save();
      return true;
    }
    return false;
  }

  async calculateStatistics(userId: string, targetDateStr?: string): Promise<ComprehensiveStatistics> {
    const userRecords = this.records.filter((r) => r.userId === userId);
    return calculateComprehensiveStatistics(userRecords, targetDateStr);
  }
}
