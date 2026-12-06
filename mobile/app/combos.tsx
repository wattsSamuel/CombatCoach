import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { difficulties } from '../constants/difficulties';
import { combatStyles, techniques } from '../constants/techniques';
import type { CombatStyle } from '../constants/techniques';

import {
    ComboBuilderDraft,
    Combo,
    deleteCombo,
    getComboBuilderDraft,
    getCombos,
    saveComboBuilderDraft,
    saveCombo,
    updateCombo,
} from '../repositories/comboRepository';
import { useAppTheme } from '../contexts/ThemeContext';

import {
    Button,
    Card,
    Field,
    Label,
    Page,
    Title,
    s,
} from '../components/CoachUI';

export default function ComboBuilder() {
    const { colors } = useAppTheme();
    const [combo, setCombo] = useState<string[]>([]);
    const [name, setName] = useState('');
    const [notes, setNotes] = useState('');
    const [difficulty, setDifficulty] = useState('');
    const [style, setStyle] = useState<'All styles' | CombatStyle>('All styles');
    const [rows, setRows] = useState<Combo[]>([]);
    const [editing, setEditing] = useState<Combo>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [draftReady, setDraftReady] = useState(false);
    const [techniqueSearch, setTechniqueSearch] = useState('');
    const [collapsedCategories, setCollapsedCategories] = useState<string[]>(
        () => Object.keys(techniques).slice(1)
    );
    const [favoriteTechniques, setFavoriteTechniques] = useState<string[]>([]);
    const [recentTechniques, setRecentTechniques] = useState<string[]>([]);

    const refresh = useCallback(async () => {
        try {
            setRows(await getCombos());
        } catch (e) {
            setError(String(e));
        }
    }, []);

    useEffect(() => {
        let active = true;
        const restoreDraft = async () => {
            try {
                const [savedRows, draft] = await Promise.all([
                    getCombos(),
                    getComboBuilderDraft(),
                ]);
                if (!active) return;

                setRows(savedRows);
                if (draft) {
                    setName(draft.name);
                    setCombo(draft.techniques);
                    setNotes(draft.notes);
                    setDifficulty(draft.difficulty);
                    setStyle(
                        combatStyles.find((item) => item === draft.style) ??
                            'All styles'
                    );
                    setFavoriteTechniques(draft.favoriteTechniques);
                    setRecentTechniques(draft.recentTechniques);

                    const savedEdit = draft.editingId
                        ? savedRows.find((row) => row.id === draft.editingId)
                        : undefined;
                    if (savedEdit) {
                        setEditing(savedEdit);
                    } else if (draft.editingId) {
                        setError(
                            'Draft restored as a new combo because the original combo is no longer available.'
                        );
                    }
                }
            } catch (e) {
                if (active) setError(String(e));
            } finally {
                if (active) setDraftReady(true);
            }
        };

        void restoreDraft();
        return () => {
            active = false;
        };
    }, []);

    useFocusEffect(
        useCallback(() => {
            void refresh();
        }, [refresh])
    );

    useEffect(() => {
        if (!draftReady) return;
        const draft: ComboBuilderDraft = {
            name,
            techniques: combo,
            notes,
            difficulty,
            style,
            editingId: editing?.id,
            favoriteTechniques,
            recentTechniques,
        };
        const timer = setTimeout(() => {
            void saveComboBuilderDraft(draft).catch((e) =>
                setError(`Could not save the combo draft: ${String(e)}`)
            );
        }, 250);
        return () => clearTimeout(timer);
    }, [
        combo,
        difficulty,
        draftReady,
        editing?.id,
        favoriteTechniques,
        name,
        notes,
        recentTechniques,
        style,
    ]);

    const clear = () => {
        setCombo([]);
        setName('');
        setNotes('');
        setDifficulty('');
        setStyle('All styles');
        setEditing(undefined);
        setError('');
    };

    const addTechnique = (technique: string) => {
        setCombo((current) => [...current, technique]);
        setRecentTechniques((current) =>
            [technique, ...current.filter((item) => item !== technique)].slice(0, 8)
        );
        setError('');
    };

    const toggleTechniqueFavorite = (technique: string) => {
        setFavoriteTechniques((current) =>
            current.includes(technique)
                ? current.filter((item) => item !== technique)
                : [technique, ...current]
        );
    };

    const moveStep = (index: number, direction: -1 | 1) => {
        setCombo((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.length) return current;
            const reordered = [...current];
            [reordered[index], reordered[target]] = [
                reordered[target],
                reordered[index],
            ];
            return reordered;
        });
    };

    const toggleCategory = (category: string) => {
        setCollapsedCategories((current) =>
            current.includes(category)
                ? current.filter((item) => item !== category)
                : [...current, category]
        );
    };

    const act = async (fn: () => Promise<unknown>) => {
        if (busy) return;

        setBusy(true);

        try {
            await fn();
            await refresh();
        } catch (e) {
            setError(String(e));
        } finally {
            setBusy(false);
        }
    };

    const submit = () => {
        if (!name.trim()) {
            setError('Enter a name for this combination.');
            return;
        }
        if (!combo.length) {
            setError('Add at least one technique to the sequence.');
            return;
        }
        setError('');

        void act(async () => {
            if (editing) {
                await updateCombo({
                    ...editing,
                    name: name.trim(),
                    techniques: combo,
                    notes,
                    difficulty,
                    style,
                });
            } else {
                await saveCombo(
                    name.trim(),
                    combo,
                    notes,
                    difficulty,
                    style
                );
            }

            clear();
        });
    };

    const groupedTechniques = useMemo(() => {
        const query = techniqueSearch.trim().toLowerCase();
        return Object.entries(techniques)
            .map(([category, items]) => ({
                category,
                items: items.filter(
                    (item) =>
                        (style === 'All styles' || item.styles.includes(style)) &&
                        item.name.toLowerCase().includes(query)
                ),
            }))
            .filter((group) => group.items.length > 0);
    }, [style, techniqueSearch]);

    const recentQuickAdd = recentTechniques.filter(
        (technique) => !favoriteTechniques.includes(technique)
    );
    const savedCombos = useMemo(
        () =>
            [...rows].sort(
                (left, right) =>
                    right.favourite - left.favourite ||
                    right.createdAt.localeCompare(left.createdAt)
            ),
        [rows]
    );

    return (
        <Page>
            <Title>Build combination</Title>
            {!draftReady ? (
                <Card>
                    <Label>Restoring your saved draft…</Label>
                </Card>
            ) : (
                <>
                    <Card>
                        <Label>
                            {editing ? 'Editing combo' : 'New combo'} · {combo.length}{' '}
                            {combo.length === 1 ? 'step' : 'steps'}
                        </Label>
                        {combo.length === 0 ? (
                            <Label>Add a technique below to begin your sequence.</Label>
                        ) : (
                            <View style={styles.steps}>
                                {combo.map((technique, index) => (
                                    <View
                                        key={`${technique}-${index}`}
                                        style={[
                                            styles.stepRow,
                                            {
                                                backgroundColor: colors.input,
                                                borderColor: colors.border,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.stepNumber,
                                                { color: colors.accentText },
                                            ]}
                                        >
                                            {index + 1}
                                        </Text>
                                        <Text
                                            style={[
                                                styles.stepName,
                                                { color: colors.text },
                                            ]}
                                        >
                                            {technique}
                                        </Text>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Move step ${index + 1} up`}
                                            accessibilityState={{ disabled: index === 0 }}
                                            disabled={index === 0}
                                            onPress={() => moveStep(index, -1)}
                                            style={[
                                                styles.stepAction,
                                                { backgroundColor: colors.secondaryButton },
                                                index === 0 && styles.disabledAction,
                                            ]}
                                        >
                                            <Text style={{ color: colors.text }}>↑</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Move step ${index + 1} down`}
                                            accessibilityState={{ disabled: index === combo.length - 1 }}
                                            disabled={index === combo.length - 1}
                                            onPress={() => moveStep(index, 1)}
                                            style={[
                                                styles.stepAction,
                                                { backgroundColor: colors.secondaryButton },
                                                index === combo.length - 1 && styles.disabledAction,
                                            ]}
                                        >
                                            <Text style={{ color: colors.text }}>↓</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Remove step ${index + 1}: ${technique}`}
                                            onPress={() =>
                                                setCombo((current) =>
                                                    current.filter((_, step) => step !== index)
                                                )
                                            }
                                            style={[
                                                styles.removeAction,
                                                { backgroundColor: colors.secondaryButton },
                                            ]}
                                        >
                                            <Text style={{ color: colors.text }}>Remove</Text>
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </View>
                        )}

                        <View style={s.row}>
                            <Button
                                title="Undo last step"
                                secondary
                                disabled={combo.length === 0}
                                onPress={() => setCombo((current) => current.slice(0, -1))}
                            />
                            <Button title="Clear draft" secondary onPress={clear} />
                        </View>

                        <Field label="Name" value={name} onChange={setName} />

                        <View>
                            <Label>Difficulty</Label>
                            <View style={s.row}>
                                {difficulties.map((item) => (
                                    <Button
                                        key={item.value}
                                        title={item.label}
                                        secondary={difficulty !== item.value}
                                        onPress={() =>
                                            setDifficulty(
                                                difficulty === item.value ? '' : item.value
                                            )
                                        }
                                    />
                                ))}
                            </View>
                        </View>

                        <View>
                            <Label>Combat style and technique filter</Label>
                            <View style={s.row}>
                                {combatStyles.map((item) => (
                                    <Button
                                        key={item}
                                        title={item}
                                        secondary={style !== item}
                                        onPress={() => setStyle(item)}
                                    />
                                ))}
                            </View>
                        </View>

                        <Field
                            label="Notes"
                            value={notes}
                            onChange={setNotes}
                            multiline
                        />
                        <Button
                            title={editing ? 'Update combo' : 'Save combo'}
                            disabled={busy}
                            onPress={submit}
                        />
                        <Label>Your draft saves automatically on this device.</Label>
                    </Card>

                    {error !== '' && (
                        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
                            {error}
                        </Text>
                    )}

                    <Card>
                        <Label>Quick add</Label>
                        {favoriteTechniques.length > 0 && (
                            <View>
                                <Label>Favorite techniques</Label>
                                <View style={s.row}>
                                    {favoriteTechniques.map((technique) => (
                                        <Button
                                            key={technique}
                                            title={`★ ${technique}`}
                                            secondary
                                            onPress={() => addTechnique(technique)}
                                        />
                                    ))}
                                </View>
                            </View>
                        )}
                        {recentQuickAdd.length > 0 && (
                            <View>
                                <Label>Recently used</Label>
                                <View style={s.row}>
                                    {recentQuickAdd.map((technique) => (
                                        <Button
                                            key={technique}
                                            title={technique}
                                            secondary
                                            onPress={() => addTechnique(technique)}
                                        />
                                    ))}
                                </View>
                            </View>
                        )}
                        {favoriteTechniques.length === 0 && recentQuickAdd.length === 0 && (
                            <Label>
                                Star techniques in the library to pin them here. Recently added
                                techniques will also appear here.
                            </Label>
                        )}
                    </Card>

                    <Card>
                        <Label>Technique library</Label>
                        <Field
                            label="Search techniques"
                            value={techniqueSearch}
                            onChange={setTechniqueSearch}
                        />
                        <Label>
                            Showing {groupedTechniques.reduce(
                                (total, group) => total + group.items.length,
                                0
                            )}{' '}
                            techniques
                        </Label>
                        {groupedTechniques.length === 0 ? (
                            <Label>No techniques match your search and style filter.</Label>
                        ) : (
                            groupedTechniques.map(({ category, items }) => {
                                const collapsed =
                                    !techniqueSearch.trim() &&
                                    collapsedCategories.includes(category);
                                return (
                                    <View key={category} style={styles.category}>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`${collapsed ? 'Expand' : 'Collapse'} ${category}`}
                                            accessibilityState={{ expanded: !collapsed }}
                                            onPress={() => toggleCategory(category)}
                                            style={[
                                                styles.categoryHeader,
                                                {
                                                    backgroundColor: colors.secondaryButton,
                                                    borderColor: colors.border,
                                                },
                                            ]}
                                        >
                                            <Text style={[styles.categoryName, { color: colors.text }]}>
                                                {category} · {items.length}
                                            </Text>
                                            <Text style={{ color: colors.secondaryText }}>
                                                {collapsed ? 'Show +' : 'Hide −'}
                                            </Text>
                                        </TouchableOpacity>
                                        {!collapsed && (
                                            <View style={styles.techniqueList}>
                                                {items.map((item) => {
                                                    const isFavorite =
                                                        favoriteTechniques.includes(item.name);
                                                    return (
                                                        <View
                                                            key={item.name}
                                                            style={[
                                                                styles.techniqueRow,
                                                                {
                                                                    backgroundColor: colors.card,
                                                                    borderColor: colors.border,
                                                                },
                                                            ]}
                                                        >
                                                            <TouchableOpacity
                                                                accessibilityRole="button"
                                                                accessibilityLabel={`Add ${item.name} to combination`}
                                                                onPress={() => addTechnique(item.name)}
                                                                style={styles.addTechnique}
                                                            >
                                                                <Text style={{ color: colors.text }}>
                                                                    {item.name}
                                                                </Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                accessibilityRole="button"
                                                                accessibilityLabel={`${isFavorite ? 'Remove' : 'Add'} ${item.name} ${isFavorite ? 'from' : 'to'} favorite techniques`}
                                                                accessibilityState={{ selected: isFavorite }}
                                                                onPress={() =>
                                                                    toggleTechniqueFavorite(item.name)
                                                                }
                                                                style={styles.favoriteAction}
                                                            >
                                                                <Text
                                                                    style={[
                                                                        styles.favoriteIcon,
                                                                        { color: isFavorite ? colors.primary : colors.secondaryText },
                                                                    ]}
                                                                >
                                                                    {isFavorite ? '★' : '☆'}
                                                                </Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    );
                                                })}
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                    </Card>

                    <Title>Saved combinations</Title>
                    {savedCombos.length === 0 ? (
                        <Label>Saved combinations will appear here.</Label>
                    ) : (
                        savedCombos.map((savedCombo) => (
                            <Card key={savedCombo.id}>
                                <Label>
                                    {savedCombo.favourite ? '★ ' : ''}
                                    {savedCombo.name}
                                </Label>
                                <Label>
                                    Difficulty: {savedCombo.difficulty || 'Not specified'}
                                </Label>
                                <Label>
                                    Style: {savedCombo.style || 'Not specified'}
                                </Label>
                                <Label>
                                    {savedCombo.techniques.join(' → ')}
                                </Label>
                                {savedCombo.notes ? <Label>{savedCombo.notes}</Label> : null}

                                <View style={s.row}>
                                    <Button
                                        title="Edit / reuse"
                                        secondary
                                        onPress={() => {
                                            setEditing(savedCombo);
                                            setName(savedCombo.name);
                                            setCombo([...savedCombo.techniques]);
                                            setNotes(savedCombo.notes ?? '');
                                            setDifficulty(savedCombo.difficulty ?? '');
                                            setStyle(
                                                combatStyles.find(
                                                    (item) => item === savedCombo.style
                                                ) ?? 'All styles'
                                            );
                                            setError('');
                                        }}
                                    />
                                    <Button
                                        title={savedCombo.favourite ? 'Unstar' : 'Star'}
                                        secondary
                                        disabled={busy}
                                        onPress={() =>
                                            void act(() =>
                                                updateCombo({
                                                    ...savedCombo,
                                                    favourite: savedCombo.favourite ? 0 : 1,
                                                })
                                            )
                                        }
                                    />
                                    <Button
                                        title="Delete"
                                        secondary
                                        disabled={busy}
                                        onPress={() =>
                                            Alert.alert(
                                                'Delete combination?',
                                                `Are you sure you want to delete "${savedCombo.name}"?`,
                                                [
                                                    { text: 'Cancel', style: 'cancel' },
                                                    {
                                                        text: 'Delete',
                                                        style: 'destructive',
                                                        onPress: () =>
                                                            void act(async () => {
                                                                await deleteCombo(savedCombo.id);
                                                                if (editing?.id === savedCombo.id) {
                                                                    clear();
                                                                }
                                                            }),
                                                    },
                                                ]
                                            )
                                        }
                                    />
                                </View>
                            </Card>
                        ))
                    )}
                </>
            )}
        </Page>
    );
}

const styles = StyleSheet.create({
    steps: { gap: 8 },
    stepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        padding: 8,
        borderWidth: 1,
        borderRadius: 8,
    },
    stepNumber: {
        width: 24,
        textAlign: 'center',
        fontWeight: 'bold',
    },
    stepName: { flex: 1, fontSize: 15 },
    stepAction: {
        width: 44,
        height: 44,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    removeAction: {
        minHeight: 44,
        paddingHorizontal: 8,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    disabledAction: { opacity: 0.4 },
    category: { gap: 8 },
    categoryHeader: {
        minHeight: 44,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    categoryName: { fontSize: 16, fontWeight: 'bold' },
    techniqueList: { gap: 6 },
    techniqueRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 8,
    },
    addTechnique: {
        flex: 1,
        minHeight: 48,
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    favoriteAction: {
        width: 48,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    favoriteIcon: { fontSize: 24 },
});
