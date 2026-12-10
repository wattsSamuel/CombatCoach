import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, Vibration, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';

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

function pickRandomCombo(pool: string[]) {
    const length = Math.min(pool.length, Math.floor(Math.random() * 3) + 4);
    return Array.from(
        { length },
        (_, index) => pool[(Math.floor(Math.random() * pool.length) + index) % pool.length]
    );
}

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
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [favoriteTechniques, setFavoriteTechniques] = useState<string[]>([]);
    const [recentTechniques, setRecentTechniques] = useState<string[]>([]);
    const [activeTab, setActiveTab] = useState<'build' | 'saved'>('build');
    const [saveDetailsOpen, setSaveDetailsOpen] = useState(false);
    const [draggedStep, setDraggedStep] = useState<number>();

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

    const clear = (force = false) => {
        const hasDraft = combo.length > 0 || name.trim() !== '' || notes.trim() !== '';
        if (!force && hasDraft) {
            Alert.alert(
                'Clear this draft?',
                'The current sequence and details will be removed.',
                [
                    { text: 'Keep editing', style: 'cancel' },
                    { text: 'Clear draft', style: 'destructive', onPress: () => clear(true) },
                ]
            );
            return;
        }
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
        void Haptics.selectionAsync().catch(() => undefined);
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

    const duplicateStep = (index: number) => {
        setCombo((current) => [
            ...current.slice(0, index + 1),
            current[index],
            ...current.slice(index + 1),
        ]);
    };

    const dropStep = (target: number) => {
        if (draggedStep === undefined || draggedStep === target) {
            setDraggedStep(undefined);
            return;
        }
        setCombo((current) => {
            const reordered = [...current];
            const [moved] = reordered.splice(draggedStep, 1);
            reordered.splice(target, 0, moved);
            return reordered;
        });
        setDraggedStep(undefined);
        void Haptics.selectionAsync().catch(() => undefined);
    };

    const generateRandomCombo = () => {
        const pool = groupedTechniques.flatMap((group) => group.items.map((item) => item.name));
        const maxLength = 6;
        if (pool.length === 0) {
            setError('No techniques match the current style and category filters.');
            return;
        }
        setCombo(pickRandomCombo(pool));
        setError('');
        Vibration.vibrate(25);
        setRecentTechniques((current) =>
            [...new Set([...pool.slice(0, maxLength), ...current])].slice(0, 8)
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

            clear(true);
        });
    };

    const groupedTechniques = (() => {
        const query = techniqueSearch.trim().toLowerCase();
        return Object.entries(techniques)
            .map(([category, items]) => ({
                category,
                items: items.filter(
                    (item) =>
                        (selectedCategory === 'All' || category === selectedCategory) &&
                        (style === 'All styles' || item.styles.includes(style)) &&
                        item.name.toLowerCase().includes(query)
                ),
            }))
            .filter((group) => group.items.length > 0);
    })();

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
            <Title>Combo builder</Title>
            <View style={styles.tabs} accessibilityRole="tablist">
                <TouchableOpacity
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activeTab === 'build' }}
                    onPress={() => setActiveTab('build')}
                    style={[
                        styles.tab,
                        {
                            backgroundColor:
                                activeTab === 'build' ? colors.primary : colors.secondaryButton,
                        },
                    ]}
                >
                    <Text
                        style={[
                            styles.tabText,
                            { color: activeTab === 'build' ? '#FFFFFF' : colors.text },
                        ]}
                    >
                        Build
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activeTab === 'saved' }}
                    onPress={() => setActiveTab('saved')}
                    style={[
                        styles.tab,
                        {
                            backgroundColor:
                                activeTab === 'saved' ? colors.primary : colors.secondaryButton,
                        },
                    ]}
                >
                    <Text
                        style={[
                            styles.tabText,
                            { color: activeTab === 'saved' ? '#FFFFFF' : colors.text },
                        ]}
                    >
                        Saved ({rows.length})
                    </Text>
                </TouchableOpacity>
            </View>
            {!draftReady ? (
                <Card>
                    <Label>Restoring your saved draft…</Label>
                </Card>
            ) : (
                <>
                    {activeTab === 'build' ? (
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
                                            accessibilityLabel={`Duplicate step ${index + 1}: ${technique}`}
                                            onPress={() => duplicateStep(index)}
                                            style={styles.stepAction}
                                        >
                                            <Ionicons
                                                name="copy-outline"
                                                size={19}
                                                color={colors.text}
                                            />
                                        </TouchableOpacity>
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
                                            <Ionicons
                                                name="trash-outline"
                                                size={20}
                                                color={colors.text}
                                            />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Select step ${index + 1} to reorder`}
                                            accessibilityState={{ selected: draggedStep === index }}
                                            onLongPress={() => {
                                                setDraggedStep(index);
                                                Vibration.vibrate(30);
                                            }}
                                            onPress={() => {
                                                if (draggedStep !== undefined) dropStep(index);
                                            }}
                                            style={[
                                                styles.stepAction,
                                                { backgroundColor: colors.secondaryButton },
                                                draggedStep === index && styles.selectedStepAction,
                                            ]}
                                        >
                                            <Ionicons
                                                name="reorder-three-outline"
                                                size={22}
                                                color={colors.text}
                                            />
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

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`${saveDetailsOpen ? 'Hide' : 'Show'} save details`}
                            accessibilityState={{ expanded: saveDetailsOpen }}
                            onPress={() => setSaveDetailsOpen((current) => !current)}
                            style={[
                                styles.detailsToggle,
                                { backgroundColor: colors.secondaryButton },
                            ]}
                        >
                            <Text style={[styles.detailsTitle, { color: colors.text }]}>
                                Save details
                            </Text>
                            <Text style={{ color: colors.secondaryText }}>
                                {saveDetailsOpen ? 'Hide −' : name || 'Add a name +'}
                            </Text>
                        </TouchableOpacity>
                        {saveDetailsOpen && (
                            <View style={styles.saveDetails}>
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
                                <Field
                                    label="Notes"
                                    value={notes}
                                    onChange={setNotes}
                                    multiline
                                />
                            </View>
                        )}
                        <Button
                            title={editing ? 'Update combo' : 'Save combo'}
                            disabled={busy}
                            onPress={() => {
                                setSaveDetailsOpen(true);
                                submit();
                            }}
                        />
                        <Label>Your draft saves automatically on this device.</Label>
                    </Card>

                    {error !== '' && (
                        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
                            {error}
                        </Text>
                    )}

                    <Card>
                        <Button title="Generate random combo" secondary onPress={generateRandomCombo} />
                        <Label>Quick add</Label>
                        {favoriteTechniques.length > 0 && (
                            <View>
                                <Label>Favorite techniques</Label>
                                <View style={s.row}>
                                    {favoriteTechniques.map((technique) => (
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
                        {combo.length > 0 && (
                            <View
                                style={[
                                    styles.sequenceReminder,
                                    {
                                        backgroundColor: colors.input,
                                        borderColor: colors.border,
                                    },
                                ]}
                            >
                                <Text
                                    numberOfLines={2}
                                    style={[styles.sequencePreview, { color: colors.text }]}
                                >
                                    {combo.length} {combo.length === 1 ? 'step' : 'steps'} · {combo.join(' → ')}
                                </Text>
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Undo last step"
                                    onPress={() => setCombo((current) => current.slice(0, -1))}
                                    style={styles.sequenceUndo}
                                >
                                    <Ionicons
                                        name="arrow-undo-outline"
                                        size={20}
                                        color={colors.accentText}
                                    />
                                </TouchableOpacity>
                            </View>
                        )}
                        <View>
                            <Label>Combat style</Label>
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
                            label="Search techniques"
                            value={techniqueSearch}
                            onChange={setTechniqueSearch}
                        />
                        <View style={s.row}>
                            {['All', ...Object.keys(techniques)].map((category) => (
                                <Button
                                    key={category}
                                    title={category}
                                    secondary={selectedCategory !== category}
                                    onPress={() => setSelectedCategory(category)}
                                />
                            ))}
                        </View>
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
                            groupedTechniques.map(({ category, items }) => (
                                <View key={category} style={styles.category}>
                                    <Text style={[styles.categoryName, { color: colors.text }]}>
                                        {category} · {items.length}
                                    </Text>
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
                                                        <Ionicons
                                                            name="add-circle-outline"
                                                            size={21}
                                                            color={colors.accentText}
                                                        />
                                                        <Text
                                                            numberOfLines={2}
                                                            style={[styles.techniqueName, { color: colors.text }]}
                                                        >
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
                                                        <Ionicons
                                                            name={isFavorite ? 'star' : 'star-outline'}
                                                            size={20}
                                                            color={isFavorite ? colors.primary : colors.secondaryText}
                                                        />
                                                    </TouchableOpacity>
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>
                            ))
                        )}
                    </Card>

                    {combo.length > 0 && (
                        <Button
                            title={editing ? 'Update combo now' : 'Save combo now'}
                            disabled={busy}
                            onPress={() => {
                                setSaveDetailsOpen(true);
                                submit();
                            }}
                        />
                    )}

                        </>
                    ) : (
                        <>
                    <Title>Saved combinations</Title>
                    {savedCombos.length === 0 ? (
                        <Label>Saved combinations will appear here.</Label>
                    ) : (
                        savedCombos.map((savedCombo) => (
                            <Card key={savedCombo.id}>
                                <Label>
                                    {savedCombo.favourite ? (
                                        <Ionicons name="star" size={16} color={colors.primary} />
                                    ) : null}
                                    {savedCombo.favourite ? ' ' : ''}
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
                                            setActiveTab('build');
                                            setSaveDetailsOpen(true);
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
                                                                    clear(true);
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
                </>
            )}
        </Page>
    );
}

const styles = StyleSheet.create({
    tabs: {
        flexDirection: 'row',
        gap: 8,
    },
    tab: {
        flex: 1,
        minHeight: 46,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabText: {
        fontSize: 15,
        fontWeight: '800',
    },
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
        width: 44,
        minHeight: 44,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    disabledAction: { opacity: 0.4 },
    selectedStepAction: {
        borderWidth: 2,
        borderColor: '#F59E0B',
    },
    detailsToggle: {
        minHeight: 48,
        borderRadius: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    detailsTitle: {
        fontSize: 15,
        fontWeight: '800',
    },
    saveDetails: { gap: 10 },
    category: { gap: 8 },
    categoryName: { fontSize: 16, fontWeight: 'bold' },
    sequenceReminder: {
        minHeight: 52,
        borderWidth: 1,
        borderRadius: 9,
        paddingLeft: 12,
        flexDirection: 'row',
        alignItems: 'center',
    },
    sequencePreview: { flex: 1, fontSize: 14, lineHeight: 20 },
    sequenceUndo: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    techniqueList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    techniqueRow: {
        width: '49%',
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 8,
    },
    addTechnique: {
        flex: 1,
        minHeight: 48,
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    techniqueName: { flex: 1, fontSize: 14, fontWeight: '600' },
    favoriteAction: {
        width: 40,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
