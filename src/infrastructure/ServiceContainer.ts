/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  IAuthRepository,
  IMaterialPresetRepository,
  IMaterialRepository,
  IStudentTaskRepository,
  IStudyRecordRepository,
  ITaskRepository,
  IUserMaterialCategoryRepository,
  IUserMaterialVisibilityRepository,
} from '../domain/repositories/index.ts';
import {
  SupabaseAuthRepository,
  SupabaseMaterialRepository,
  SupabaseStudentTaskRepository,
  SupabaseStudyRecordRepository,
  SupabaseTaskRepository,
} from './repositories/SupabaseRepositories.ts';
import { FirestoreUserMaterialCategoryRepository } from './repositories/UserMaterialCategoryRepository.ts';
import { FirestoreMaterialPresetRepository } from './repositories/MaterialPresetRepository.ts';
import { FirestoreUserMaterialVisibilityRepository } from './repositories/UserMaterialVisibilityRepository.ts';

/**
 * ServiceContainer (DDD Dependency Injection Container)
 * 
 * Supabase / Firestore 連携リポジトリ実装を管理。
 * クラウドデータベースへのリアルタイム双方向同期およびオフラインフォールバックを提供。
 */
export class ServiceContainer {
  private static instance: ServiceContainer;

  public studyRecordRepository: IStudyRecordRepository;
  public taskRepository: ITaskRepository;
  public studentTaskRepository: IStudentTaskRepository;
  public materialRepository: IMaterialRepository;
  public materialPresetRepository: IMaterialPresetRepository;
  public userMaterialCategoryRepository: IUserMaterialCategoryRepository;
  public userMaterialVisibilityRepository: IUserMaterialVisibilityRepository;
  public authRepository: IAuthRepository;

  private constructor() {
    this.studyRecordRepository = new SupabaseStudyRecordRepository();
    this.taskRepository = new SupabaseTaskRepository();
    this.studentTaskRepository = new SupabaseStudentTaskRepository();
    this.materialRepository = new SupabaseMaterialRepository();
    this.materialPresetRepository = new FirestoreMaterialPresetRepository();
    this.userMaterialCategoryRepository = new FirestoreUserMaterialCategoryRepository();
    this.userMaterialVisibilityRepository = new FirestoreUserMaterialVisibilityRepository();
    this.authRepository = new SupabaseAuthRepository();
  }

  public static getInstance(): ServiceContainer {
    if (!ServiceContainer.instance) {
      ServiceContainer.instance = new ServiceContainer();
    }
    return ServiceContainer.instance;
  }
}

export const services = ServiceContainer.getInstance();
