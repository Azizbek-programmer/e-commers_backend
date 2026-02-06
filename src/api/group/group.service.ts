import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { GroupEntity } from 'src/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseService } from 'src/infrastructure';
import { TeacherService } from '../teacher/teacher.service';
import { successRes } from 'src/infrastructure/response/success.response';
import { ISuccess } from 'src/infrastructure/pagination/successResponse';

@Injectable()
export class GroupService extends BaseService<
  CreateGroupDto,
  UpdateGroupDto,
  GroupEntity
> {
  constructor(
    @InjectRepository(GroupEntity)
    private readonly groupRepo: Repository<GroupEntity>,
    private readonly teacherService: TeacherService,
  ) {
    super(groupRepo);
  }

  async createGroup(createGroupDto: CreateGroupDto): Promise<ISuccess> {
    let teacherEntity = undefined;

    if (createGroupDto.teacherId) {
      const existsTeacher = await this.teacherService.findOneById(
        createGroupDto.teacherId,
      );
      teacherEntity = (existsTeacher as any).data ?? existsTeacher;
    }

    const createdGroup = this.groupRepo.create({
      ...createGroupDto,
      teacher: teacherEntity,
    });

    const saved = await this.groupRepo.save(createdGroup);
    return successRes(saved, 201);
  }

async findForTeacher(teacherId: string, groupId: string) {
  const group = await this.groupRepo
    .createQueryBuilder('group')
    .leftJoinAndSelect('group.teacher', 'teacher')
    .leftJoinAndSelect('group.students', 'student')
    .where('group.id = :groupId', { groupId })
    .andWhere('group.teacherId = :teacherId', { teacherId })
    .select([
      'group.id',
      'group.name',
      'group.startTime',
      'group.endTime',
      'group.durationInMonths',
      'teacher.id',
      'teacher.name',
      'teacher.avatarUrl',
      'student.id',
      'student.name',
      'student.email', // agar studentda boshqa fieldlar bo‘lsa qo‘shish mumkin
    ])
    .getMany(); // getMany() bilan student array’i ham keladi

  if (!group || group.length === 0) {
    throw new NotFoundException('Group not found');
  }

  // Har bir guruh uchun studentCount va formatted object
  const formatted = group.map(g => ({
    id: g.id,
    name: g.name,
    startTime: g.startTime,
    endTime: g.endTime,
    durationInMonths: g.durationInMonths,
    teacher: {
      id: g.teacher.id,
      name: g.teacher.name,
      avatarUrl: g.teacher.avatarUrl,
    },
    students: g.students, // studentlar array’i
    studentCount: g.students.length,
  }))[0]; // faqat bitta guruh olamiz

  return successRes(formatted);
}



  async findForStudent(studentId: string, groupId: string) {
    const group = await this.groupRepo
      .createQueryBuilder('group')
      .leftJoin('group.students', 'student')
      .where('group.id = :groupId', { groupId })
      .andWhere('student.id = :studentId', { studentId })
      .select([
        'group.id',
        'group.name',
        'group.startTime',
        'group.endTime',
        'group.durationInMonths',
        'student.name',
      ])
      .getOne();

    return successRes(group);
  }

  async updateGroup(id: string, dto: UpdateGroupDto) {
    const group = await this.groupRepo.findOne({
      where: { id },
    });
    if (!group) {
      throw new NotFoundException(`Group with ID ${id} not found`);
    }

    let teacherEntity = undefined;
    if (dto.teacherId) {
      const existsTeacher = await this.teacherService.findOneById(
        dto.teacherId,
      );
      teacherEntity = (existsTeacher as any).data ?? existsTeacher;
    }

    const updatedGroup = this.groupRepo.merge(group, {
      ...dto,
      teacher: teacherEntity,
    });

    const saved = await this.groupRepo.save(updatedGroup);

    return successRes(saved, 200);
  }


  async findMyGroupsWithStudentCount(teacherId: string) {
  const groups = await this.groupRepo.find({
    where: { teacherId },
    relations: ['students', 'teacher'],
    order: { createdAt: 'DESC' },
  });

  // Har bir guruhga studentCount qo‘shamiz
  const formatted = groups.map(group => ({
    ...group,
    studentCount: group.students.length,
  }));

  return successRes(formatted);
}

}
