/*
 * 自创练习：温度传感器统计（结构体数组）
 *
 * 输入格式：
 *   第一行：n（传感器个数，1~100）
 *   接下来 n 行：每行 编号 温度
 * 输出：温度最高的编号与温度、平均温度、温度超过 30 的个数
 *
 * 编译：gcc -std=c11 -Wall -Wextra -o practice struct_array_practice.c
 */
#include <stdio.h>

#define MAX_N 100
#define THRESHOLD 30.0

struct Sensor {
    int id;
    double temp;
};

/* 返回温度最高的传感器下标；调用前保证 n >= 1 */
static int find_max_index(const struct Sensor a[], int n)
{
    int best = 0;
    for (int i = 1; i < n; i++) {
        if (a[i].temp > a[best].temp) {
            best = i;
        }
    }
    return best;
}

static double average_temp(const struct Sensor a[], int n)
{
    double sum = 0.0;
    for (int i = 0; i < n; i++) {
        sum += a[i].temp;
    }
    return sum / n;
}

static int count_above(const struct Sensor a[], int n, double limit)
{
    int count = 0;
    for (int i = 0; i < n; i++) {
        if (a[i].temp > limit) {
            count++;
        }
    }
    return count;
}

int main(void)
{
    struct Sensor a[MAX_N];
    int n;

    if (scanf("%d", &n) != 1 || n < 1 || n > MAX_N) {
        printf("invalid n\n");
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%d %lf", &a[i].id, &a[i].temp) != 2) {
            printf("invalid input at line %d\n", i + 1);
            return 1;
        }
    }

    int k = find_max_index(a, n);
    printf("max: id=%d temp=%.1f\n", a[k].id, a[k].temp);
    printf("average: %.2f\n", average_temp(a, n));
    printf("above %.0f: %d\n", THRESHOLD, count_above(a, n, THRESHOLD));
    return 0;
}
