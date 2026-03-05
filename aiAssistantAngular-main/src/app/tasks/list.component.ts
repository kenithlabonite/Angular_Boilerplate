import { Component, OnInit } from '@angular/core';
import { TaskService } from '@app/_services/task.service';
import { Task } from '@app/_models/task';

@Component({ templateUrl: 'list.component.html' })
export class ListComponent implements OnInit {
    tasks: Task[] = [];
    loading = false;
    showForm = false;
    newTask = { title: '', description: '', deadline: '' };
    taskToDelete: number | null = null;
    showDeleteModal = false;
    showFormError = false;
    showDuplicateError = false;
    showSuccess = false;
    selectedUser: any = null; // Placeholder for user info, if needed
    showDeadlineError = false;

    // Edit
    showEditModal = false;
    editTask: Partial<Task> & { id?: number; deadlineInput?: string } = {};
    editError = '';

    // Deactivate
    taskToDeactivate: number | null = null;
    showDeactivateModal = false;

    // Activity Log
    showLog = false;
    logs: { time: string; user: string; action: string; task: string }[] = [];

    // Summary dropdown toggles
    showCompletedList = false;
    showDeactivatedList = false;

    constructor(private taskService: TaskService) {}

    ngOnInit() { this.loadTasks(); }

    loadTasks() {
        this.loading = true;
        this.taskService.getAll().subscribe(tasks => {
            this.tasks = tasks
                .filter(t => t.isActive !== false)
                .sort((a, b) => {
                    if (a.status === 'Completed' && b.status !== 'Completed') return 1;
                    if (a.status !== 'Completed' && b.status === 'Completed') return -1;
                    // ✅ Sort by updated_at if available, otherwise created_at
                    const dateA = new Date(a.updated_at || a.created_at).getTime();
                    const dateB = new Date(b.updated_at || b.created_at).getTime();
                    return dateB - dateA;
                });
            this.loading = false;
            this.buildLogs();
        });
    }

    buildLogs() {
        this.logs = this.tasks.map(t => ({
            time: t.created_at,
            user: t.creator
                ? `${t.creator.firstName} ${t.creator.lastName}`
                : (this.selectedUser ? `${this.selectedUser.firstName} ${this.selectedUser.lastName}` : 'Unknown'),
            action: 'Created',
            task: t.title
        })).sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    }



    get highTasks() { return this.tasks.filter(t => t.priority === 'High' && t.status !== 'Completed'); }
    get mediumTasks() { return this.tasks.filter(t => t.priority === 'Medium' && t.status !== 'Completed'); }
    get lowTasks() { return this.tasks.filter(t => t.priority === 'Low' && t.status !== 'Completed'); }
    get completedTasks() { return this.tasks.filter(t => t.status === 'Completed'); }

    safeDate(val: string): Date | null {
        if (!val) return null;
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d;
    }

    createTask() {
        this.showDuplicateError = false;
        this.showDeadlineError = false;

        if (!this.newTask.title || !this.newTask.description) {
            this.showFormError = true;
            return;
        }
        this.showFormError = false;

        // ✅ DEADLINE VALIDATION - timezone-safe
        if (this.newTask.deadline) {
            const [year, month, day] = this.newTask.deadline.split('-').map(Number);
            const selectedDate = new Date(year, month - 1, day); // local time, no UTC shift
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (selectedDate < today) {
                this.showDeadlineError = true;
                return;
            }
        }

        // Duplicate check  
        const isDuplicate = this.tasks.some(
            t => t.title.trim().toLowerCase() === this.newTask.title.trim().toLowerCase()
            && t.isActive !== false
        );
        if (isDuplicate) {
            this.showDuplicateError = true;
            return;
        }

        this.taskService.create(this.newTask).subscribe({
            next: () => {
                this.newTask = { title: '', description: '', deadline: '' };
                this.showForm = false;
                this.showSuccess = true;
                setTimeout(() => this.showSuccess = false, 3000);
                this.loadTasks();
            },
            error: (err) => {
                // err is a plain STRING from the interceptor, not an object
                const message = typeof err === 'string' ? err.toLowerCase() : '';
                
                if (message.includes('duplicate')) {
                    this.showDuplicateError = true;
                } else if (message.includes('past') || message.includes('invalid deadline')) {
                    this.showDeadlineError = true;
                }
            }
        });
    }

    // Edit
    openEdit(task: Task) {
        this.editTask = { 
            ...task, 
            deadlineInput: this.deadlineInputValue(task) // ✅ pre-fill the date input
        };
        this.editError = '';
        this.showEditModal = true;
    }

    deadlineInputValue(task: Task): string {
        const d = this.safeDate(task.deadline);
        return d ? d.toISOString().split('T')[0] : '';
    }
    
    submitEdit() {
        if (!this.editTask.title || !this.editTask.description) {
            this.editError = 'Title and description are required.';
            return;
        }
        this.taskService.edit(this.editTask.id!, {
            title: this.editTask.title,
            description: this.editTask.description,
            deadline: this.editTask.deadlineInput || undefined // ✅ ADD
        }).subscribe({
            next: () => {
                this.showEditModal = false;
                this.loadTasks();
            },
            error: (err) => {
                const message = typeof err === 'string' ? err.toLowerCase() : '';
                if (message.includes('past') || message.includes('invalid deadline')) {
                    this.editError = '❌ Invalid deadline — the description contains a past year deadline.';
                } else {
                    this.editError = 'Failed to update task. Please try again.';
                }
            }
        });
    }

    // Deactivate
    promptDeactivate(id: number) {
        this.taskToDeactivate = id;
        this.showDeactivateModal = true;
    }

    confirmDeactivate() {
        if (!this.taskToDeactivate) return;
        this.taskService.deactivate(this.taskToDeactivate).subscribe(() => {
            this.taskToDeactivate = null;
            this.showDeactivateModal = false;
            this.loadTasks();
        });
    }

    // Delete
    deleteTask(id: number) {
        this.taskToDelete = id;
        this.showDeleteModal = true;
    }

    confirmDelete() {
        if (!this.taskToDelete) return;
        this.taskService.delete(this.taskToDelete).subscribe(() => {
            this.taskToDelete = null;
            this.showDeleteModal = false;
            this.loadTasks();
        });
    }

    get today(): string {
        return new Date().toISOString().split('T')[0];
    }
}