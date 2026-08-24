import type { QueryKey, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import type { AuthResponse, Complaint, ComplaintDetail, ComplaintInput, ComplaintUpdate, DashboardStats, GetComplaintsParams, HealthStatus, LoginInput, Notice, NoticeInput, RegisterInput, User } from './api.schemas';
import { customFetch } from '../custom-fetch';
import type { ErrorType, BodyType } from '../custom-fetch';
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
export declare const getHealthCheckUrl: () => string;
/**
 * Returns server health status
 * @summary Health check
 */
export declare const healthCheck: (options?: Parameters<typeof customFetch>[1]) => Promise<HealthStatus>;
export declare const getHealthCheckQueryKey: () => readonly ["/api/healthz"];
export declare const getHealthCheckQueryOptions: <TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData> & {
    queryKey: QueryKey;
};
export type HealthCheckQueryResult = NonNullable<Awaited<ReturnType<typeof healthCheck>>>;
export type HealthCheckQueryError = ErrorType<unknown>;
/**
 * @summary Health check
 */
export declare function useHealthCheck<TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getRegisterUrl: () => string;
export declare const register: (registerInput: RegisterInput, options?: Parameters<typeof customFetch>[1]) => Promise<AuthResponse>;
export declare const getRegisterMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof register>>, TError, {
        data: BodyType<RegisterInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof register>>, TError, {
    data: BodyType<RegisterInput>;
}, TContext>;
export type RegisterMutationResult = NonNullable<Awaited<ReturnType<typeof register>>>;
export type RegisterMutationBody = BodyType<RegisterInput>;
export type RegisterMutationError = ErrorType<void>;
export declare const useRegister: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof register>>, TError, {
        data: BodyType<RegisterInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof register>>, TError, {
    data: BodyType<RegisterInput>;
}, TContext>;
export declare const getLoginUrl: () => string;
export declare const login: (loginInput: LoginInput, options?: Parameters<typeof customFetch>[1]) => Promise<AuthResponse>;
export declare const getLoginMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
        data: BodyType<LoginInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
    data: BodyType<LoginInput>;
}, TContext>;
export type LoginMutationResult = NonNullable<Awaited<ReturnType<typeof login>>>;
export type LoginMutationBody = BodyType<LoginInput>;
export type LoginMutationError = ErrorType<void>;
export declare const useLogin: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
        data: BodyType<LoginInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof login>>, TError, {
    data: BodyType<LoginInput>;
}, TContext>;
export declare const getGetCurrentUserUrl: () => string;
export declare const getCurrentUser: (options?: Parameters<typeof customFetch>[1]) => Promise<User>;
export declare const getGetCurrentUserQueryKey: () => readonly ["/api/auth/me"];
export declare const getGetCurrentUserQueryOptions: <TData = Awaited<ReturnType<typeof getCurrentUser>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCurrentUser>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCurrentUser>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCurrentUserQueryResult = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
export type GetCurrentUserQueryError = ErrorType<unknown>;
export declare function useGetCurrentUser<TData = Awaited<ReturnType<typeof getCurrentUser>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCurrentUser>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetComplaintsUrl: (params?: GetComplaintsParams) => string;
export declare const getComplaints: (params?: GetComplaintsParams, options?: Parameters<typeof customFetch>[1]) => Promise<Complaint[]>;
export declare const getGetComplaintsQueryKey: (params?: GetComplaintsParams) => readonly ["/api/complaints", ...GetComplaintsParams[]];
export declare const getGetComplaintsQueryOptions: <TData = Awaited<ReturnType<typeof getComplaints>>, TError = ErrorType<unknown>>(params?: GetComplaintsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getComplaints>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getComplaints>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetComplaintsQueryResult = NonNullable<Awaited<ReturnType<typeof getComplaints>>>;
export type GetComplaintsQueryError = ErrorType<unknown>;
export declare function useGetComplaints<TData = Awaited<ReturnType<typeof getComplaints>>, TError = ErrorType<unknown>>(params?: GetComplaintsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getComplaints>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateComplaintUrl: () => string;
export declare const createComplaint: (complaintInput: ComplaintInput, options?: Parameters<typeof customFetch>[1]) => Promise<Complaint>;
export declare const getCreateComplaintMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createComplaint>>, TError, {
        data: BodyType<ComplaintInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createComplaint>>, TError, {
    data: BodyType<ComplaintInput>;
}, TContext>;
export type CreateComplaintMutationResult = NonNullable<Awaited<ReturnType<typeof createComplaint>>>;
export type CreateComplaintMutationBody = BodyType<ComplaintInput>;
export type CreateComplaintMutationError = ErrorType<unknown>;
export declare const useCreateComplaint: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createComplaint>>, TError, {
        data: BodyType<ComplaintInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createComplaint>>, TError, {
    data: BodyType<ComplaintInput>;
}, TContext>;
export declare const getGetComplaintUrl: (id: number) => string;
export declare const getComplaint: (id: number, options?: Parameters<typeof customFetch>[1]) => Promise<ComplaintDetail>;
export declare const getGetComplaintQueryKey: (id: number) => readonly [`/api/complaints/${number}`];
export declare const getGetComplaintQueryOptions: <TData = Awaited<ReturnType<typeof getComplaint>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getComplaint>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getComplaint>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetComplaintQueryResult = NonNullable<Awaited<ReturnType<typeof getComplaint>>>;
export type GetComplaintQueryError = ErrorType<unknown>;
export declare function useGetComplaint<TData = Awaited<ReturnType<typeof getComplaint>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getComplaint>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateComplaintUrl: (id: number) => string;
export declare const updateComplaint: (id: number, complaintUpdate: ComplaintUpdate, options?: Parameters<typeof customFetch>[1]) => Promise<ComplaintDetail>;
export declare const getUpdateComplaintMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateComplaint>>, TError, {
        id: number;
        data: BodyType<ComplaintUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateComplaint>>, TError, {
    id: number;
    data: BodyType<ComplaintUpdate>;
}, TContext>;
export type UpdateComplaintMutationResult = NonNullable<Awaited<ReturnType<typeof updateComplaint>>>;
export type UpdateComplaintMutationBody = BodyType<ComplaintUpdate>;
export type UpdateComplaintMutationError = ErrorType<unknown>;
export declare const useUpdateComplaint: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateComplaint>>, TError, {
        id: number;
        data: BodyType<ComplaintUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateComplaint>>, TError, {
    id: number;
    data: BodyType<ComplaintUpdate>;
}, TContext>;
export declare const getDeleteComplaintUrl: (id: number) => string;
export declare const deleteComplaint: (id: number, options?: Parameters<typeof customFetch>[1]) => Promise<void>;
export declare const getDeleteComplaintMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteComplaint>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteComplaint>>, TError, {
    id: number;
}, TContext>;
export type DeleteComplaintMutationResult = NonNullable<Awaited<ReturnType<typeof deleteComplaint>>>;
export type DeleteComplaintMutationError = ErrorType<void>;
export declare const useDeleteComplaint: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteComplaint>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteComplaint>>, TError, {
    id: number;
}, TContext>;
export declare const getGetNoticesUrl: () => string;
export declare const getNotices: (options?: Parameters<typeof customFetch>[1]) => Promise<Notice[]>;
export declare const getGetNoticesQueryKey: () => readonly ["/api/notices"];
export declare const getGetNoticesQueryOptions: <TData = Awaited<ReturnType<typeof getNotices>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getNotices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getNotices>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetNoticesQueryResult = NonNullable<Awaited<ReturnType<typeof getNotices>>>;
export type GetNoticesQueryError = ErrorType<unknown>;
export declare function useGetNotices<TData = Awaited<ReturnType<typeof getNotices>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getNotices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateNoticeUrl: () => string;
export declare const createNotice: (noticeInput: NoticeInput, options?: Parameters<typeof customFetch>[1]) => Promise<Notice>;
export declare const getCreateNoticeMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createNotice>>, TError, {
        data: BodyType<NoticeInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createNotice>>, TError, {
    data: BodyType<NoticeInput>;
}, TContext>;
export type CreateNoticeMutationResult = NonNullable<Awaited<ReturnType<typeof createNotice>>>;
export type CreateNoticeMutationBody = BodyType<NoticeInput>;
export type CreateNoticeMutationError = ErrorType<unknown>;
export declare const useCreateNotice: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createNotice>>, TError, {
        data: BodyType<NoticeInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createNotice>>, TError, {
    data: BodyType<NoticeInput>;
}, TContext>;
export declare const getGetDashboardStatsUrl: () => string;
export declare const getDashboardStats: (options?: Parameters<typeof customFetch>[1]) => Promise<DashboardStats>;
export declare const getGetDashboardStatsQueryKey: () => readonly ["/api/admin/stats"];
export declare const getGetDashboardStatsQueryOptions: <TData = Awaited<ReturnType<typeof getDashboardStats>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getDashboardStats>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getDashboardStats>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetDashboardStatsQueryResult = NonNullable<Awaited<ReturnType<typeof getDashboardStats>>>;
export type GetDashboardStatsQueryError = ErrorType<unknown>;
export declare function useGetDashboardStats<TData = Awaited<ReturnType<typeof getDashboardStats>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getDashboardStats>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export {};
//# sourceMappingURL=api.d.ts.map